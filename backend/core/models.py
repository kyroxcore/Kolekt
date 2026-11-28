import secrets
import uuid

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.db.models import Sum
from django.utils import timezone
from django.utils.text import slugify

OPERATORS = [("MTN", "MTN"), ("MOOV", "Moov"), ("CELTIIS", "Celtiis")]


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, phone, password=None, **extra):
        if not phone:
            raise ValueError("Le téléphone est obligatoire")
        user = self.model(phone=phone, username=phone, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, phone, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("full_name", "Administrateur")
        return self.create_user(phone, password, **extra)


class User(AbstractUser):
    """Compte unique : on est organisateur, validateur ou membre selon la collecte."""

    full_name = models.CharField("nom complet", max_length=120)
    phone = models.CharField("téléphone", max_length=20, unique=True)
    email = models.EmailField(blank=True)
    momo_operator = models.CharField(max_length=10, choices=OPERATORS, blank=True)
    momo_number = models.CharField(max_length=20, blank=True)
    default_operator = models.CharField(max_length=10, choices=OPERATORS, default="MTN")
    language = models.CharField(max_length=5, default="fr")
    notifications_enabled = models.BooleanField(default=True)
    pin_hash = models.CharField(max_length=128, blank=True)
    pin_failures = models.PositiveSmallIntegerField(default=0)
    pin_locked_until = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = []
    objects = UserManager()

    def set_pin(self, pin):
        self.pin_hash = make_password(pin)

    def check_pin(self, pin):
        return bool(self.pin_hash) and check_password(pin, self.pin_hash)

    @property
    def initials(self):
        return (self.full_name or self.phone)[:1].upper()

    def __str__(self):
        return self.full_name or self.phone


def gen_ref(prefix):
    return f"{prefix}-{secrets.randbelow(9000) + 1000}{secrets.token_hex(1).upper()}"


class Collecte(models.Model):
    MODE_CHOICES = [("simple", "Simple"), ("event", "Événement")]
    STATUS_CHOICES = [("open", "En cours"), ("closed", "Clôturée")]
    SHARE_CHOICES = [("suggested", "Montant suggéré"), ("fixed", "Part fixe"), ("free", "Montant libre")]
    SURPLUS_CHOICES = [("", "—"), ("refund", "Remboursement"), ("carry", "Report"), ("donate", "Don")]

    title = models.CharField(max_length=150)
    description = models.TextField(blank=True, max_length=600)
    slug = models.SlugField(max_length=180, unique=True)
    event_type = models.CharField(max_length=60)
    goal = models.PositiveIntegerField()
    deadline = models.DateField()
    mode = models.CharField(max_length=10, choices=MODE_CHOICES, default="event")
    share_type = models.CharField(max_length=10, choices=SHARE_CHOICES, default="suggested")
    share_amount = models.PositiveIntegerField(null=True, blank=True)
    expected_participants = models.PositiveIntegerField(null=True, blank=True)
    required_approvals = models.PositiveSmallIntegerField(default=2)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="open")
    surplus_action = models.CharField(max_length=10, choices=SURPLUS_CHOICES, blank=True, default="")
    organizer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="organized")
    created_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    thanks_sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title)[:150] or "collecte"
            slug, i = base, 2
            while Collecte.objects.filter(slug=slug).exists():
                slug, i = f"{base}-{i}", i + 1
            self.slug = slug
        super().save(*args, **kwargs)

    # --- Chiffres de la caisse -------------------------------------------------
    @property
    def collected(self):
        return self.contributions.filter(status="success").aggregate(s=Sum("amount"))["s"] or 0

    @property
    def paid_out(self):
        return self.payouts.filter(status__in=Payout.SPENT_STATUSES).aggregate(s=Sum("amount"))["s"] or 0

    @property
    def reserved(self):
        """Montants en cours de validation : bloqués mais pas encore sortis."""
        return self.payouts.filter(status="pending").aggregate(s=Sum("amount"))["s"] or 0

    @property
    def available(self):
        return self.collected - self.paid_out

    def role_of(self, user):
        if not user or not user.is_authenticated:
            return None
        if self.organizer_id == user.id:
            return "organizer"
        m = self.memberships.filter(user=user).first()
        return m.role if m else None

    def validators(self):
        return User.objects.filter(memberships__collecte=self, memberships__role="validator")

    def __str__(self):
        return self.title


class Membership(models.Model):
    ROLE_CHOICES = [("organizer", "Organisateur"), ("validator", "Validateur"), ("member", "Membre")]
    collecte = models.ForeignKey(Collecte, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default="member")
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("collecte", "user")
        ordering = ["joined_at"]


class Vendor(models.Model):
    """Prestataire : seul destinataire possible des fonds."""

    collecte = models.ForeignKey(Collecte, on_delete=models.CASCADE, related_name="vendors")
    service = models.CharField("poste / service", max_length=100)
    name = models.CharField("nom du prestataire", max_length=120, blank=True)
    holder_name = models.CharField("titulaire du compte", max_length=120)
    operator = models.CharField(max_length=10, choices=OPERATORS)
    phone = models.CharField(max_length=20)
    budget = models.PositiveIntegerField()
    position = models.PositiveSmallIntegerField(default=0)
    # Ajouté après la création : doit être approuvé par les validateurs.
    approved = models.BooleanField(default=True)
    approvals = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="vendor_approvals")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["position", "id"]

    @property
    def paid(self):
        return self.payouts.filter(status__in=Payout.SPENT_STATUSES).aggregate(s=Sum("amount"))["s"] or 0


class Contribution(models.Model):
    STATUS = [("pending", "En attente"), ("success", "Payé"), ("failed", "Échec")]
    collecte = models.ForeignKey(Collecte, on_delete=models.PROTECT, related_name="contributions")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="contributions")
    amount = models.PositiveIntegerField()
    fee = models.PositiveIntegerField(default=0)  # frais de service payés en plus de la part
    operator = models.CharField(max_length=10, choices=OPERATORS)
    phone = models.CharField(max_length=20)
    anonymous = models.BooleanField(default=False)
    status = models.CharField(max_length=10, choices=STATUS, default="pending")
    reference = models.CharField(max_length=20, unique=True)
    provider_ref = models.CharField(max_length=60, blank=True)
    # Clé envoyée par le navigateur : un double clic ou un renvoi ne crée jamais un deuxième paiement.
    idempotency_key = models.CharField(max_length=64, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "idempotency_key"], name="contribution_unique_idempotency"),
        ]

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = gen_ref("PAY")
        super().save(*args, **kwargs)


class Payout(models.Model):
    """Paiement sortant vers un prestataire enregistré."""

    MODE = [("transfer", "Transfert direct"), ("manual", "Marqué payé hors appli")]
    STATUS = [
        ("pending", "En attente de validation"),
        ("rejected", "Refusé"),
        ("transferred", "Transféré"),
        ("confirmed", "Confirmé par le prestataire"),
        ("manual", "Payé hors appli"),
    ]
    SPENT_STATUSES = ("transferred", "confirmed", "manual")

    collecte = models.ForeignKey(Collecte, on_delete=models.PROTECT, related_name="payouts")
    vendor = models.ForeignKey(Vendor, on_delete=models.PROTECT, related_name="payouts")
    amount = models.PositiveIntegerField()
    operator = models.CharField(max_length=10, choices=OPERATORS)
    mode = models.CharField(max_length=10, choices=MODE, default="transfer")
    reason = models.CharField("motif", max_length=200, blank=True)
    proof = models.FileField("justificatif", upload_to="proofs/", blank=True, null=True)
    status = models.CharField(max_length=12, choices=STATUS, default="pending")
    reference = models.CharField(max_length=20, unique=True)
    provider_ref = models.CharField(max_length=60, blank=True)
    vendor_token = models.CharField(max_length=40, unique=True, default=uuid.uuid4)
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payout_requests")
    created_at = models.DateTimeField(auto_now_add=True)
    executed_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.reference:
            self.reference = gen_ref("COL")
        super().save(*args, **kwargs)


class Validation(models.Model):
    DECISION = [("approve", "Approuvé"), ("reject", "Refusé")]
    payout = models.ForeignKey(Payout, on_delete=models.CASCADE, related_name="validations")
    validator = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="validations")
    decision = models.CharField(max_length=10, choices=DECISION)
    comment = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("payout", "validator")


class AuditLog(models.Model):
    """Journal d'audit non modifiable : ni mise à jour ni suppression."""

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    collecte = models.ForeignKey(Collecte, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit")
    action = models.CharField(max_length=40)
    label = models.CharField(max_length=255)
    amount = models.PositiveIntegerField(null=True, blank=True)
    level = models.CharField(max_length=10, default="ok")  # ok / wait / no
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at", "-id"]

    def save(self, *args, **kwargs):
        if self.pk:
            raise PermissionError("Le journal d'audit n'est pas modifiable.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError("Le journal d'audit n'est pas modifiable.")

    @classmethod
    def log(cls, action, label, actor=None, collecte=None, amount=None, level="ok"):
        return cls.objects.create(action=action, label=label, actor=actor, collecte=collecte, amount=amount, level=level)


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    collecte = models.ForeignKey(Collecte, on_delete=models.CASCADE, null=True, blank=True)
    kind = models.CharField(max_length=30)
    title = models.CharField(max_length=150)
    body = models.TextField(blank=True)
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Report(models.Model):
    """Signalement d'une collecte (vu par l'administration)."""

    collecte = models.ForeignKey(Collecte, on_delete=models.CASCADE, related_name="reports")
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    reason = models.TextField()
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
