from django.conf import settings
from django.db.models import Sum
from django.utils import timezone
from rest_framework import serializers

from .auth import normalize_phone
from .models import OPERATORS, AuditLog, Collecte, Contribution, Notification, Payout, User, Vendor
from .services import vendor_funding

OPS = [o for o, _ in OPERATORS]


class UserSerializer(serializers.ModelSerializer):
    has_pin = serializers.SerializerMethodField()
    organized_count = serializers.SerializerMethodField()
    joined_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "full_name", "phone", "email", "momo_operator", "momo_number", "default_operator",
            "language", "notifications_enabled", "is_staff", "has_pin", "organized_count", "joined_count",
        ]
        read_only_fields = ["id", "phone", "is_staff"]

    def get_has_pin(self, u):
        return bool(u.pin_hash)

    def get_organized_count(self, u):
        return u.organized.count()

    def get_joined_count(self, u):
        return u.memberships.exclude(role="organizer").count()


class UserMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "full_name", "phone"]


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=20)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(min_length=6, write_only=True)
    password_confirm = serializers.CharField(write_only=True)

    def validate_phone(self, v):
        v = normalize_phone(v)
        if User.objects.filter(phone=v).exists():
            raise serializers.ValidationError("Ce numéro a déjà un compte.")
        return v

    def validate(self, data):
        if data["password"] != data["password_confirm"]:
            raise serializers.ValidationError({"password_confirm": "Les mots de passe ne correspondent pas."})
        return data

    def create(self, data):
        return User.objects.create_user(
            phone=data["phone"], password=data["password"], full_name=data["full_name"], email=data.get("email", "")
        )


def share_url(c):
    return f"{settings.FRONTEND_URL.rstrip('/')}/c/{c.slug}"


def user_paid(c, user):
    return c.contributions.filter(user=user, status="success").aggregate(s=Sum("amount"))["s"] or 0


class CollecteListSerializer(serializers.ModelSerializer):
    collected = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    my_paid = serializers.SerializerMethodField()
    participants = serializers.SerializerMethodField()

    class Meta:
        model = Collecte
        fields = [
            "id", "slug", "title", "event_type", "goal", "deadline", "mode", "status", "collected",
            "role", "my_paid", "participants", "share_amount", "created_at", "closed_at",
        ]

    def get_collected(self, c):
        return c.collected

    def get_role(self, c):
        return c.role_of(self.context["request"].user)

    def get_my_paid(self, c):
        return user_paid(c, self.context["request"].user)

    def get_participants(self, c):
        return c.memberships.count()


class VendorInputSerializer(serializers.Serializer):
    service = serializers.CharField(max_length=100)
    name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    holder_name = serializers.CharField(max_length=120)
    operator = serializers.ChoiceField(choices=OPS)
    phone = serializers.CharField(max_length=20)
    budget = serializers.IntegerField(min_value=1)


class MemberInputSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()
    role = serializers.ChoiceField(choices=["validator", "member"])


class CollecteCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    description = serializers.CharField(max_length=600, required=False, allow_blank=True, default="")
    event_type = serializers.CharField(max_length=60)
    goal = serializers.IntegerField(min_value=1000)
    deadline = serializers.DateField()
    mode = serializers.ChoiceField(choices=["simple", "event"])
    share_type = serializers.ChoiceField(choices=["suggested", "fixed", "free"], default="suggested")
    share_amount = serializers.IntegerField(min_value=100, required=False, allow_null=True)
    expected_participants = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    required_approvals = serializers.IntegerField(min_value=2, max_value=3, default=2)
    vendors = VendorInputSerializer(many=True)
    members = MemberInputSerializer(many=True)

    def validate_deadline(self, v):
        if v < timezone.localdate():
            raise serializers.ValidationError("La date limite est déjà passée.")
        return v

    def validate(self, data):
        if data["mode"] == "event" and not data["vendors"]:
            raise serializers.ValidationError({"vendors": "Ajoute au moins un prestataire en mode événement."})
        if data["share_type"] == "fixed" and not data.get("share_amount"):
            raise serializers.ValidationError({"share_amount": "Indique le montant de la part fixe."})
        if sum(v["budget"] for v in data["vendors"]) > data["goal"]:
            raise serializers.ValidationError({"vendors": "Le budget des prestataires dépasse l'objectif."})
        n_val = sum(1 for m in data["members"] if m["role"] == "validator")
        if n_val < data["required_approvals"]:
            raise serializers.ValidationError(
                {"members": f"Choisis au moins {data['required_approvals']} validateurs."}
            )
        me = self.context["request"].user.id
        if any(m["user_id"] == me for m in data["members"]):
            raise serializers.ValidationError({"members": "L'organisateur ne peut pas être validateur."})
        return data


class VendorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vendor
        fields = ["id", "service", "name", "holder_name", "operator", "phone", "budget", "approved"]


class PayoutSerializer(serializers.ModelSerializer):
    vendor = VendorSerializer()
    validations = serializers.SerializerMethodField()
    approvals = serializers.SerializerMethodField()
    requested_by = UserMiniSerializer()
    vendor_confirm_url = serializers.SerializerMethodField()
    proof_url = serializers.SerializerMethodField()

    class Meta:
        model = Payout
        fields = [
            "id", "vendor", "amount", "operator", "mode", "reason", "status", "reference", "provider_ref",
            "requested_by", "created_at", "executed_at", "confirmed_at", "validations", "approvals",
            "vendor_confirm_url", "proof_url",
        ]

    def get_validations(self, p):
        decided = {v.validator_id: v for v in p.validations.all()}
        out = []
        for u in p.collecte.validators():
            v = decided.get(u.id)
            out.append({
                "validator": {"id": u.id, "full_name": u.full_name},
                "decision": v.decision if v else None,
                "at": v.created_at if v else None,
            })
        return out

    def get_approvals(self, p):
        return {"count": p.validations.filter(decision="approve").count(), "required": p.collecte.required_approvals}

    def get_vendor_confirm_url(self, p):
        if p.status != "transferred":
            return None
        req = self.context.get("request")
        if not req or p.collecte.organizer_id != req.user.id:
            return None
        return f"{settings.FRONTEND_URL.rstrip('/')}/prestataire/{p.vendor_token}"

    def get_proof_url(self, p):
        req = self.context.get("request")
        return req.build_absolute_uri(p.proof.url) if p.proof and req else None


class ContributionSerializer(serializers.ModelSerializer):
    contributor = serializers.SerializerMethodField()
    collecte_title = serializers.CharField(source="collecte.title", read_only=True)

    class Meta:
        model = Contribution
        fields = ["id", "contributor", "amount", "fee", "operator", "status", "reference", "created_at", "anonymous", "collecte_title"]

    def get_contributor(self, c):
        req = self.context.get("request")
        if c.anonymous and not (req and req.user.id == c.user_id):
            return "Anonyme"
        return c.user.full_name


class AuditSerializer(serializers.ModelSerializer):
    actor = serializers.CharField(source="actor.full_name", default=None)
    collecte_title = serializers.CharField(source="collecte.title", default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "action", "label", "amount", "level", "actor", "collecte_title", "created_at"]


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "read", "collecte", "created_at"]


def collecte_detail(c, request):
    user = request.user
    role = c.role_of(user)
    paid_by_user = dict(
        c.contributions.filter(status="success").values("user_id").annotate(s=Sum("amount")).values_list("user_id", "s")
    )
    members = [
        {
            "id": m.user.id, "full_name": m.user.full_name, "phone": m.user.phone, "role": m.role,
            "paid_total": paid_by_user.get(m.user.id, 0),
        }
        for m in c.memberships.select_related("user")
    ]
    expected = max(c.expected_participants or 0, len(members))
    funding = vendor_funding(c)
    vendors = []
    for row in funding:
        v = row["vendor"]
        vendors.append({
            **VendorSerializer(v).data,
            "paid": row["paid"], "funded": row["funded"], "percent": row["percent"], "state": row["state"],
            "pending_payout_id": row["pending"].id if row["pending"] else None,
            "approvals_count": v.approvals.count(),
            "i_approved": v.approvals.filter(pk=user.pk).exists(),
        })
    ctx = {"request": request}
    is_validator = role == "validator"
    # Une ligne par participant : ses versements successifs sont additionnés.
    # Les versements anonymes restent sur une ligne à part, pour ne pas révéler qui les a faits.
    totals = {}
    for k in c.contributions.filter(status="success").select_related("user"):
        hidden = k.anonymous and k.user_id != user.id
        row = totals.setdefault((k.user_id, hidden), {"amount": 0, "count": 0, "name": "Anonyme" if hidden else k.user.full_name})
        row["amount"] += k.amount
        row["count"] += 1
    contributors = [
        {"key": f"c{i}", **row} for i, row in enumerate(sorted(totals.values(), key=lambda r: -r["amount"]))
    ]
    return {
        **CollecteListSerializer(c, context=ctx).data,
        "description": c.description,
        "share_type": c.share_type,
        "expected_participants": c.expected_participants,
        "required_approvals": c.required_approvals,
        "surplus_action": c.surplus_action,
        "thanks_sent_at": c.thanks_sent_at,
        "organizer": UserMiniSerializer(c.organizer).data,
        "share_url": share_url(c),
        "stats": {
            "collected": c.collected, "paid_out": c.paid_out, "available": c.available, "reserved": c.reserved,
            "payers": len(paid_by_user), "expected": expected, "remaining": max(c.goal - c.collected, 0),
            "days_left": (c.deadline - timezone.localdate()).days,
            "budget_total": sum(v["budget"] for v in vendors if v["approved"]),
        },
        "members": members,
        "vendors": vendors,
        "contributions": ContributionSerializer(c.contributions.filter(status="success").select_related("user")[:100], many=True, context=ctx).data,
        "contributors": contributors,
        "payouts": PayoutSerializer(c.payouts.select_related("vendor", "requested_by"), many=True, context=ctx).data,
        "me": {
            "role": role, "is_validator": is_validator, "paid_total": paid_by_user.get(user.id, 0),
            "pending_decisions": [
                p.id for p in c.payouts.filter(status="pending") if is_validator and not p.validations.filter(validator=user).exists()
            ],
        },
    }
