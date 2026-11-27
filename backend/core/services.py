"""Logique métier : financement des postes, validations multiples, transferts."""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from .ai import fmt
from .models import AuditLog, Collecte, Contribution, Membership, Notification, Payout, Validation
from .payments import get_gateway


def notify(users, kind, title, body="", collecte=None):
    Notification.objects.bulk_create(
        [Notification(user=u, kind=kind, title=title, body=body, collecte=collecte) for u in users if u.notifications_enabled]
    )


def member_users(collecte):
    return [m.user for m in collecte.memberships.select_related("user")]


def vendor_funding(collecte):
    """Répartit la caisse disponible sur les postes, dans l'ordre, pour savoir lesquels sont financés."""
    pool = collecte.available
    pending = {p.vendor_id: p for p in collecte.payouts.filter(status="pending")}
    rows = []
    for v in collecte.vendors.all():
        paid = v.paid
        if not v.approved:
            rows.append({"vendor": v, "paid": paid, "funded": 0, "percent": 0, "state": "unapproved", "pending": None})
            continue
        need = max(v.budget - paid, 0)
        alloc = min(pool, need)
        pool -= alloc
        funded = paid + alloc
        pct = round(100 * funded / v.budget) if v.budget else 100
        if paid >= v.budget:
            state = "paid"
        elif v.id in pending:
            state = "validating"
        elif funded >= v.budget:
            state = "ready"
        else:
            state = "waiting"
        rows.append({"vendor": v, "paid": paid, "funded": funded, "percent": min(pct, 100), "state": state, "pending": pending.get(v.id)})
    return rows


@transaction.atomic
def record_contribution(collecte, user, amount, operator, phone, anonymous):
    if collecte.status != "open":
        raise ValidationError("Cette collecte est clôturée.")
    if collecte.share_type == "fixed" and collecte.share_amount and amount != collecte.share_amount:
        raise ValidationError(f"La part est fixée à {fmt(collecte.share_amount)}.")
    Membership.objects.get_or_create(collecte=collecte, user=user, defaults={"role": "member"})
    before = collecte.collected
    c = Contribution.objects.create(collecte=collecte, user=user, amount=amount, operator=operator, phone=phone, anonymous=anonymous)
    result = get_gateway().collect(amount=amount, operator=operator, phone=phone, description=collecte.title)
    c.status = "success" if result["ok"] else "failed"
    c.provider_ref = result["ref"]
    c.save()
    who = "Anonyme" if anonymous else user.full_name
    if not result["ok"]:
        AuditLog.log("contribution_failed", f"Échec contribution {fmt(amount)} ({who})", user, collecte, amount, "no")
        raise ValidationError(result["message"])
    AuditLog.log("contribution", f"Contribution {fmt(amount)} · {who}", user, collecte, amount)
    notify([user], "receipt", f"Reçu #{c.reference}", f"{fmt(amount)} reçus pour « {collecte.title} ». Merci !", collecte)
    notify([collecte.organizer], "payment", "Paiement reçu", f"{who} a versé {fmt(amount)}.", collecte)
    if before < collecte.goal <= collecte.collected:
        notify(member_users(collecte), "goal", "Objectif atteint 🎉", f"« {collecte.title} » a atteint {fmt(collecte.goal)}.", collecte)
        AuditLog.log("goal_reached", "Objectif atteint", None, collecte, collecte.goal)
    return c


@transaction.atomic
def request_payout(collecte, user, vendor, amount, operator, mode, reason="", proof=None):
    if collecte.organizer_id != user.id:
        raise PermissionDenied("Seul l'organisateur peut demander un paiement.")
    if collecte.status != "open":
        raise ValidationError("Collecte clôturée.")
    if vendor.collecte_id != collecte.id or not vendor.approved:
        raise ValidationError("Ce prestataire n'est pas un destinataire validé de la collecte.")
    if collecte.payouts.filter(vendor=vendor, status="pending").exists():
        raise ValidationError("Une demande est déjà en cours pour ce prestataire.")
    remaining = vendor.budget - vendor.paid
    if amount <= 0 or amount > remaining:
        raise ValidationError(f"Montant invalide : il reste {fmt(remaining)} à payer sur ce poste.")
    if amount > collecte.available - collecte.reserved:
        raise ValidationError("Fonds disponibles insuffisants.")
    if collecte.validators().count() < collecte.required_approvals:
        raise ValidationError("Pas assez de validateurs pour approuver ce paiement.")
    p = Payout.objects.create(
        collecte=collecte, vendor=vendor, amount=amount, operator=operator, mode=mode,
        reason=reason, proof=proof, requested_by=user,
    )
    AuditLog.log("payout_request", f"Demande {vendor.service} {fmt(amount)}", user, collecte, amount, "wait")
    notify(list(collecte.validators()), "validation", "Validation demandée",
           f"{vendor.service} : {fmt(amount)} vers {vendor.holder_name}.", collecte)
    return p


@transaction.atomic
def decide_payout(payout, user, decision, comment=""):
    payout = Payout.objects.select_for_update().get(pk=payout.pk)
    collecte = payout.collecte
    if payout.status != "pending":
        raise ValidationError("Cette demande est déjà traitée.")
    if not collecte.validators().filter(pk=user.pk).exists():
        raise PermissionDenied("Seuls les validateurs de la collecte peuvent décider.")
    if payout.validations.filter(validator=user).exists():
        raise ValidationError("Tu as déjà donné ta décision.")
    Validation.objects.create(payout=payout, validator=user, decision=decision, comment=comment)
    AuditLog.log("validation", f"{'Approbation' if decision == 'approve' else 'Refus'} {payout.vendor.service} · {user.full_name}",
                 user, collecte, payout.amount, "ok" if decision == "approve" else "no")
    approvals = payout.validations.filter(decision="approve").count()
    rejects = payout.validations.filter(decision="reject").count()
    n_validators = collecte.validators().count()
    if approvals >= collecte.required_approvals:
        AuditLog.log("validation_done", f"Validation ×{approvals} · {payout.vendor.service}", None, collecte, payout.amount)
        execute_payout(payout)
    elif rejects > n_validators - collecte.required_approvals:
        payout.status = "rejected"
        payout.save()
        AuditLog.log("payout_rejected", f"Paiement {payout.vendor.service} refusé", None, collecte, payout.amount, "no")
        notify([collecte.organizer], "rejected", "Paiement refusé", f"{payout.vendor.service} : demande refusée.", collecte)
    return payout


def execute_payout(payout):
    collecte = payout.collecte
    if payout.amount > collecte.available:
        raise ValidationError("Fonds insuffisants au moment du transfert.")
    v = payout.vendor
    if payout.mode == "transfer":
        res = get_gateway().transfer(amount=payout.amount, operator=payout.operator, phone=v.phone, description=collecte.title)
        if not res["ok"]:
            raise ValidationError(res["message"])
        payout.status, payout.provider_ref = "transferred", res["ref"]
        label = f"Transfert {v.service} {fmt(payout.amount)}"
    else:
        payout.status = "manual"
        label = f"{v.service} marqué payé (hors appli) {fmt(payout.amount)}"
    payout.executed_at = timezone.now()
    payout.save()
    AuditLog.log("payout", label, None, collecte, payout.amount)
    notify(member_users(collecte), "payout", "Prestataire payé", f"{v.service} : {fmt(payout.amount)} versés.", collecte)


def confirm_by_vendor(payout):
    if payout.status != "transferred":
        raise ValidationError("Rien à confirmer.")
    payout.status, payout.confirmed_at = "confirmed", timezone.now()
    payout.save()
    AuditLog.log("vendor_confirm", f"{payout.vendor.service} confirme la réception", None, payout.collecte, payout.amount)
    notify([payout.collecte.organizer], "confirm", "Réception confirmée", f"{payout.vendor.service} a confirmé.", payout.collecte)


@transaction.atomic
def approve_vendor(vendor, user):
    collecte = vendor.collecte
    if not collecte.validators().filter(pk=user.pk).exists():
        raise PermissionDenied("Seuls les validateurs approuvent un nouveau bénéficiaire.")
    vendor.approvals.add(user)
    if vendor.approvals.count() >= collecte.required_approvals and not vendor.approved:
        vendor.approved = True
        vendor.save()
        AuditLog.log("vendor_approved", f"Bénéficiaire {vendor.service} approuvé", None, collecte)


@transaction.atomic
def close_collecte(collecte, user):
    if collecte.organizer_id != user.id:
        raise PermissionDenied("Seul l'organisateur peut clôturer.")
    if collecte.payouts.filter(status="pending").exists():
        raise ValidationError("Des paiements attendent encore une validation.")
    collecte.status, collecte.closed_at = "closed", timezone.now()
    collecte.save()
    AuditLog.log("close", "Collecte clôturée", user, collecte, collecte.collected)


def get_collecte_for(user, pk):
    c = Collecte.objects.filter(pk=pk).first()
    if not c:
        from django.http import Http404
        raise Http404
    if not (c.role_of(user) or user.is_staff):
        raise PermissionDenied("Tu ne fais pas partie de cette collecte.")
    return c
