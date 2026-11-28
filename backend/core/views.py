from django.contrib.auth import authenticate
from django.db import transaction
from django.db.models import Q, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response

from . import ai, security, services
from django.conf import settings
from .auth import normalize_phone
from .models import OPERATORS, AuditLog, Collecte, Contribution, Membership, Notification, Payout, Report, User, Vendor
from .payments import PaymentError, get_gateway
from .report import build_pdf
from .serializers import (
    AuditSerializer, CollecteCreateSerializer, CollecteListSerializer, ContributionSerializer,
    NotificationSerializer, PayoutSerializer, RegisterSerializer, UserMiniSerializer, UserSerializer,
    VendorInputSerializer, collecte_detail, share_url,
)

OPS = [o for o, _ in OPERATORS]


def _int(value, field):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ValidationError({field: "Nombre attendu."})


# --- Authentification ----------------------------------------------------------

@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([security.RegisterThrottle])
def register(request):
    s = RegisterSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    user = s.save()
    AuditLog.log("register", f"Nouveau compte · {user.full_name}", user)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data}, status=201)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([security.LoginThrottle, security.LoginAccountThrottle])
def login(request):
    user = authenticate(request, username=request.data.get("identifier"), password=request.data.get("password"))
    if not user:
        return Response({"detail": "Identifiants incorrects."}, status=400)
    # Nouveau jeton à chaque connexion : un ancien jeton volé ne sert plus.
    Token.objects.filter(user=user).delete()
    token = Token.objects.create(user=user)
    return Response({"token": token.key, "user": UserSerializer(user).data})


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=204)


@api_view(["GET", "PATCH"])
def me(request):
    if request.method == "PATCH":
        s = UserSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
    return Response(UserSerializer(request.user).data)


@api_view(["POST"])
def set_pin(request):
    pin = str(request.data.get("pin", ""))
    if not (pin.isdigit() and len(pin) == 4):
        raise ValidationError({"pin": "Le code doit contenir 4 chiffres."})
    if request.user.pin_hash and not request.user.check_pin(str(request.data.get("current_pin", ""))):
        raise ValidationError({"current_pin": "Code actuel incorrect."})
    request.user.set_pin(pin)
    request.user.save()
    AuditLog.log("pin", "Code de sécurité modifié", request.user)
    return Response({"ok": True})


@api_view(["POST"])
def change_password(request):
    u = request.user
    if not u.check_password(request.data.get("current", "")):
        raise ValidationError({"current": "Mot de passe actuel incorrect."})
    new = request.data.get("new", "")
    if len(new) < 6:
        raise ValidationError({"new": "6 caractères minimum."})
    u.set_password(new)
    u.save()
    return Response({"ok": True})


@api_view(["GET"])
def search_users(request):
    q = request.query_params.get("q", "").strip()
    if len(q) < 2:
        return Response([])
    qs = User.objects.filter(Q(full_name__icontains=q) | Q(phone__icontains=q.replace(" ", ""))).exclude(pk=request.user.pk)
    return Response(UserMiniSerializer(qs[:10], many=True).data)


# --- Collectes -------------------------------------------------------------------

@api_view(["GET", "POST"])
def collectes(request):
    if request.method == "POST":
        return create_collecte(request)
    user = request.user
    qs = Collecte.objects.filter(memberships__user=user).distinct()
    st = request.query_params.get("status")
    if st in ("open", "closed"):
        qs = qs.filter(status=st)
    q = request.query_params.get("q", "").strip()
    if q:
        qs = qs.filter(Q(title__icontains=q) | Q(event_type__icontains=q))
    role = request.query_params.get("role")
    if role == "organizer":
        qs = qs.filter(organizer=user)
    elif role == "participant":
        qs = qs.exclude(organizer=user)
    return Response(CollecteListSerializer(qs, many=True, context={"request": request}).data)


def create_collecte(request):
    s = CollecteCreateSerializer(data=request.data, context={"request": request})
    s.is_valid(raise_exception=True)
    d = s.validated_data
    user = request.user
    security.assert_vendors_distinct(d["vendors"])
    invited = list(User.objects.filter(pk__in=[m["user_id"] for m in d["members"]]))
    for v in d["vendors"]:
        # Ni l'organisateur ni un membre invité ne peut figurer parmi les bénéficiaires.
        owner = next((u for u in [user, *invited] if security.phone_key(v["phone"]) in security.user_keys(u)), None)
        if owner:
            AuditLog.log("fraud_blocked", f"Création refusée : le prestataire {v['service']} utilise le numéro de {owner.full_name}", user, None, level="no")
            raise ValidationError({"vendors": f"« {v['service']} » : ce numéro appartient à {'toi' if owner == user else owner.full_name}. "
                                              "Un membre ne peut pas être payé comme prestataire."})
    with transaction.atomic():
        c = Collecte.objects.create(
            title=d["title"], description=d.get("description", ""), event_type=d["event_type"], goal=d["goal"], deadline=d["deadline"], mode=d["mode"],
            share_type=d["share_type"], share_amount=d.get("share_amount"), expected_participants=d.get("expected_participants"),
            required_approvals=d["required_approvals"], organizer=user,
        )
        Membership.objects.create(collecte=c, user=user, role="organizer")
        for i, v in enumerate(d["vendors"]):
            Vendor.objects.create(collecte=c, position=i, approved=False, **{**v, "phone": normalize_phone(v["phone"])})
        for m in d["members"]:
            u = User.objects.filter(pk=m["user_id"]).first()
            if u:
                Membership.objects.get_or_create(collecte=c, user=u, defaults={"role": m["role"]})
        AuditLog.log("create", f"Collecte créée · {c.title}", user, c, c.goal)
        others = [m.user for m in c.memberships.exclude(user=user).select_related("user")]
        services.notify(others, "invite", "Nouvelle collecte", f"{user.full_name} t'a ajouté à « {c.title} ».", c)
        if c.vendors.exists():
            services.notify(list(c.validators()), "validation", "Prestataires à vérifier",
                            f"Vérifie les bénéficiaires de « {c.title} » avant tout paiement.", c)
    return Response(collecte_detail(c, request), status=201)


@api_view(["GET"])
def collecte(request, pk):
    c = services.get_collecte_for(request.user, pk)
    return Response(collecte_detail(c, request))


@api_view(["GET"])
@permission_classes([AllowAny])
def public_collecte(request, slug):
    c = get_object_or_404(Collecte, slug=slug)
    return Response({
        "id": c.id, "slug": c.slug, "title": c.title, "description": c.description, "event_type": c.event_type, "goal": c.goal,
        "collected": c.collected, "contributors": c.contributions.filter(status="success").values("user").distinct().count(), "deadline": c.deadline, "status": c.status, "organizer": c.organizer.full_name,
        "participants": c.memberships.count(), "share_amount": c.share_amount, "share_type": c.share_type,
        "role": c.role_of(request.user),
    })


@api_view(["POST"])
def join(request, slug):
    c = get_object_or_404(Collecte, slug=slug)
    if c.status != "open":
        raise ValidationError("Collecte clôturée.")
    _, created = Membership.objects.get_or_create(collecte=c, user=request.user, defaults={"role": "member"})
    if created:
        AuditLog.log("join", f"{request.user.full_name} a rejoint", request.user, c)
        # Alerte si ce nouveau membre possède le numéro d'un prestataire : ce prestataire ne pourra plus être payé.
        keys = security.user_keys(request.user)
        for v in c.vendors.all():
            if security.phone_key(v.phone) in keys:
                AuditLog.log("fraud_alert", f"{request.user.full_name} a rejoint avec le numéro du prestataire {v.service} : paiements bloqués",
                             request.user, c, level="no")
                services.notify([c.organizer, *c.validators()], "alert", "Alerte de sécurité",
                                f"{request.user.full_name} utilise le numéro du prestataire {v.service}. Les paiements vers ce numéro sont bloqués.", c)
    return Response({"id": c.id})


@api_view(["POST"])
@throttle_classes([security.MoneyThrottle])
def contribute(request, pk):
    c = services.get_collecte_for(request.user, pk)
    op = request.data.get("operator")
    if op not in OPS:
        raise ValidationError({"operator": "Opérateur invalide."})
    phone = normalize_phone(request.data.get("phone", ""))
    if len(phone) < 8:
        raise ValidationError({"phone": "Numéro invalide."})
    amount = _int(request.data.get("amount"), "amount")
    if amount < 100:
        raise ValidationError({"amount": "Montant minimum : 100 FCFA."})
    if amount > settings.MAX_CONTRIBUTION:
        raise ValidationError({"amount": f"Montant maximum par paiement : {ai.fmt(settings.MAX_CONTRIBUTION)}."})
    key = str(request.data.get("idempotency_key") or "")[:64] or None
    contrib = services.record_contribution(c, request.user, amount, op, phone, bool(request.data.get("anonymous")), key)
    return Response(ContributionSerializer(contrib, context={"request": request}).data, status=201)


@api_view(["GET"])
def receipt(request, ref):
    contrib = get_object_or_404(Contribution, reference=ref, user=request.user)
    return Response(ContributionSerializer(contrib, context={"request": request}).data)


@api_view(["POST"])
@throttle_classes([security.MoneyThrottle])
def add_vendor(request, pk):
    c = services.get_collecte_for(request.user, pk)
    if c.organizer_id != request.user.id:
        raise PermissionDenied("Seul l'organisateur ajoute un prestataire.")
    s = VendorInputSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    security.assert_not_member_vendor(c, s.validated_data["phone"], request.user, where="ajout")
    if any(security.phone_key(x.phone) == security.phone_key(s.validated_data["phone"]) for x in c.vendors.all()):
        raise ValidationError({"phone": "Ce numéro est déjà celui d'un autre prestataire."})
    v = Vendor.objects.create(collecte=c, position=c.vendors.count(), approved=False,
                              **{**s.validated_data, "phone": normalize_phone(s.validated_data["phone"])})
    AuditLog.log("vendor_add", f"Nouveau bénéficiaire proposé · {v.service}", request.user, c, v.budget, "wait")
    services.notify(list(c.validators()), "vendor", "Nouveau bénéficiaire à valider", v.service, c)
    return Response({"id": v.id}, status=201)


@api_view(["POST"])
@throttle_classes([security.MoneyThrottle])
def approve_vendor(request, pk):
    v = get_object_or_404(Vendor, pk=pk)
    if v.collecte.validators().filter(pk=request.user.pk).exists():
        services.verify_pin(request.user, request.data.get("pin"), v.collecte)
        security.assert_not_member_vendor(v.collecte, v.phone, request.user, where="approbation")
    services.approve_vendor(v, request.user)
    return Response({"approved": v.approved})


@api_view(["POST"])
def momo_lookup(request):
    if security.phone_key(request.data.get("phone", "")) in security.user_keys(request.user):
        raise ValidationError({"phone": "C'est ton propre numéro : tu ne peux pas être payé comme prestataire."})
    try:
        name = get_gateway().lookup_holder(operator=request.data.get("operator"), phone=request.data.get("phone", ""))
    except PaymentError as e:
        raise ValidationError({"phone": str(e)})
    return Response({"holder_name": name})


@api_view(["POST"])
@throttle_classes([security.MoneyThrottle])
def create_payout(request, pk):
    c = services.get_collecte_for(request.user, pk)
    vendor = get_object_or_404(Vendor, pk=request.data.get("vendor_id"), collecte=c)
    mode = request.data.get("mode", "transfer")
    if mode not in ("transfer", "manual"):
        raise ValidationError({"mode": "Mode invalide."})
    if mode == "manual" and not request.FILES.get("proof"):
        raise ValidationError({"proof": "Joins un justificatif pour un paiement hors appli."})
    op = request.data.get("operator") or vendor.operator
    if op not in OPS:
        raise ValidationError({"operator": "Opérateur invalide."})
    amount = _int(request.data.get("amount") or (vendor.budget - vendor.paid), "amount")
    security.validate_proof(request.FILES.get("proof"))
    # Vérifié ici, hors transaction, pour que la tentative bloquée reste dans le journal d'audit.
    security.assert_not_member_vendor(c, vendor.phone, request.user, where="paiement")
    p = services.request_payout(c, request.user, vendor, amount, op, mode, request.data.get("reason", ""), request.FILES.get("proof"))
    return Response(PayoutSerializer(p, context={"request": request}).data, status=201)


@api_view(["GET"])
def payout(request, pk):
    p = get_object_or_404(Payout, pk=pk)
    services.get_collecte_for(request.user, p.collecte_id)
    return Response(payout_data(p, request))


def payout_data(p, request):
    data = PayoutSerializer(p, context={"request": request}).data
    data["collecte"] = {"id": p.collecte_id, "title": p.collecte.title}
    data["can_decide"] = (
        p.status == "pending"
        and p.collecte.validators().filter(pk=request.user.pk).exists()
        and not p.validations.filter(validator=request.user).exists()
    )
    return data


@api_view(["POST"])
@throttle_classes([security.MoneyThrottle])
def decide(request, pk):
    p = get_object_or_404(Payout, pk=pk)
    decision = request.data.get("decision")
    if decision not in ("approve", "reject"):
        raise ValidationError({"decision": "approve ou reject"})
    if decision == "approve" and p.collecte.validators().filter(pk=request.user.pk).exists():
        services.verify_pin(request.user, request.data.get("pin"), p.collecte)
    services.decide_payout(p, request.user, decision, request.data.get("comment", ""))
    p.refresh_from_db()
    return Response(payout_data(p, request))


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def vendor_confirm(request, token):
    p = get_object_or_404(Payout, vendor_token=token)
    if request.method == "POST":
        services.confirm_by_vendor(p)
    return Response({
        "service": p.vendor.service, "holder_name": p.vendor.holder_name, "amount": p.amount,
        "collecte": p.collecte.title, "reference": p.reference, "status": p.status,
    })


@api_view(["POST"])
def remind(request, pk):
    c = services.get_collecte_for(request.user, pk)
    if c.organizer_id != request.user.id:
        raise PermissionDenied()
    text = request.data.get("text") or ai.reminder(c)["text"]
    paid = set(c.contributions.filter(status="success").values_list("user_id", flat=True))
    targets = [m.user for m in c.memberships.exclude(role="organizer").select_related("user") if m.user_id not in paid]
    services.notify(targets, "reminder", f"Relance · {c.title}", text, c)
    AuditLog.log("reminder", f"Relance envoyée à {len(targets)} membre(s)", request.user, c, level="wait")
    return Response({"sent": len(targets), "text": f"{text}\n{share_url(c)}"})


@api_view(["POST"])
def close(request, pk):
    c = services.get_collecte_for(request.user, pk)
    services.close_collecte(c, request.user)
    return Response(collecte_detail(c, request))


@api_view(["POST"])
def surplus(request, pk):
    c = services.get_collecte_for(request.user, pk)
    if c.organizer_id != request.user.id:
        raise PermissionDenied()
    action = request.data.get("action")
    if action not in ("refund", "carry", "donate"):
        raise ValidationError({"action": "refund, carry ou donate"})
    c.surplus_action = action
    c.save()
    label = dict(Collecte.SURPLUS_CHOICES)[action]
    AuditLog.log("surplus", f"Surplus : {label} ({ai.fmt(c.available)})", request.user, c, c.available)
    services.notify(services.member_users(c), "surplus", "Décision sur le surplus", f"{label} de {ai.fmt(c.available)}.", c)
    return Response(collecte_detail(c, request))


@api_view(["POST"])
def send_thanks(request, pk):
    c = services.get_collecte_for(request.user, pk)
    if c.organizer_id != request.user.id:
        raise PermissionDenied()
    text = request.data.get("text") or ai.thanks(c)["text"]
    payers = User.objects.filter(contributions__collecte=c, contributions__status="success").distinct()
    services.notify(list(payers), "thanks", f"Merci ! · {c.title}", text, c)
    c.thanks_sent_at = timezone.now()
    c.save()
    AuditLog.log("thanks", f"Remerciements envoyés ({payers.count()})", request.user, c)
    return Response({"sent": payers.count()})


@api_view(["GET"])
def report_pdf(request, pk):
    c = services.get_collecte_for(request.user, pk)
    pdf = build_pdf(c)
    resp = HttpResponse(pdf, content_type="application/pdf")
    resp["Content-Disposition"] = f'attachment; filename="rapport-{c.slug}.pdf"'
    return resp


@api_view(["POST"])
def signal(request, pk):
    c = services.get_collecte_for(request.user, pk)
    reason = (request.data.get("reason") or "").strip()
    if not reason:
        raise ValidationError({"reason": "Explique le problème."})
    Report.objects.create(collecte=c, reporter=request.user, reason=reason)
    AuditLog.log("signal", f"Signalement · {c.title}", request.user, c, level="no")
    return Response({"ok": True}, status=201)


@api_view(["GET"])
def collecte_audit(request, pk):
    c = services.get_collecte_for(request.user, pk)
    return Response(AuditSerializer(c.audit.select_related("actor")[:200], many=True).data)


# --- IA --------------------------------------------------------------------------

@api_view(["POST"])
def ai_budget(request):
    participants = request.data.get("participants")
    goal = request.data.get("goal")
    return Response(ai.budget(request.data.get("event_type", ""), _int(participants, "participants") if participants else None,
                              _int(goal, "goal") if goal else 0))


@api_view(["POST"])
def ai_collecte(request, pk, kind):
    c = services.get_collecte_for(request.user, pk)
    if kind == "reminder":
        return Response(ai.reminder(c, request.data.get("tone", "amical")))
    if kind == "summary":
        return Response(ai.summary(c))
    if kind == "thanks":
        return Response(ai.thanks(c))
    if kind == "ask":
        return Response(ai.ask(c, request.data.get("question", "")))
    raise ValidationError("Type inconnu.")


# --- Notifications ---------------------------------------------------------------

@api_view(["GET"])
def notifications(request):
    qs = request.user.notifications.all()[:50]
    return Response({
        "unread": request.user.notifications.filter(read=False).count(),
        "items": NotificationSerializer(qs, many=True).data,
    })


@api_view(["POST"])
def notifications_read(request):
    request.user.notifications.filter(read=False).update(read=True)
    return Response({"ok": True})


# --- Administration --------------------------------------------------------------

@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_overview(request):
    volume = Contribution.objects.filter(status="success").aggregate(s=Sum("amount"))["s"] or 0
    return Response({
        "collectes": Collecte.objects.count(),
        "collectes_open": Collecte.objects.filter(status="open").count(),
        "users": User.objects.count(),
        "volume": volume,
        "paid_out": Payout.objects.filter(status__in=Payout.SPENT_STATUSES).aggregate(s=Sum("amount"))["s"] or 0,
        "reports_open": Report.objects.filter(resolved=False).count(),
        "audit": AuditSerializer(AuditLog.objects.select_related("actor", "collecte")[:100], many=True).data,
    })


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_reports(request):
    return Response([
        {"id": r.id, "collecte": r.collecte.title, "reporter": r.reporter.full_name, "reason": r.reason,
         "resolved": r.resolved, "created_at": r.created_at}
        for r in Report.objects.select_related("collecte", "reporter")
    ])


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_resolve_report(request, pk):
    r = get_object_or_404(Report, pk=pk)
    r.resolved = True
    r.save()
    AuditLog.log("report_resolved", f"Signalement traité · {r.collecte.title}", request.user, r.collecte)
    return Response({"ok": True})
