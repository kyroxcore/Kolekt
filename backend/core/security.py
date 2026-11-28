"""Défenses anti-fraude : un membre ne peut jamais être bénéficiaire, contrôle des fichiers, authentification."""
import re
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle

from .models import AuditLog


# ---------------------------------------------------------------------------
# 1. Un membre de la collecte ne peut pas être prestataire
# ---------------------------------------------------------------------------
def phone_key(value):
    """Compare les numéros sur leurs 8 derniers chiffres : « +229 01 66 00 00 00 », « 0166000000 » et « 66000000 »
    désignent le même compte mobile money."""
    digits = re.sub(r"\D", "", str(value or ""))
    return digits[-8:] if len(digits) >= 8 else digits


def user_keys(user):
    return {k for k in (phone_key(user.phone), phone_key(user.momo_number)) if k}


def member_phone_keys(collecte, extra_users=()):
    keys = set()
    users = [m.user for m in collecte.memberships.select_related("user")] + list(extra_users)
    for u in users:
        keys |= user_keys(u)
    return keys


def member_owning(collecte, phone, extra_users=()):
    key = phone_key(phone)
    users = [m.user for m in collecte.memberships.select_related("user")] + list(extra_users)
    return next((u for u in users if key and key in user_keys(u)), None)


def assert_not_member_vendor(collecte, phone, actor=None, extra_users=(), where="ajout"):
    """Bloque (et trace) tout bénéficiaire dont le numéro appartient à un membre : organisateur, validateur ou participant."""
    owner = member_owning(collecte, phone, extra_users)
    if owner:
        AuditLog.log("fraud_blocked", f"Bénéficiaire refusé ({where}) : le numéro appartient au membre {owner.full_name}",
                     actor, collecte, level="no")
        raise ValidationError({"phone": "Ce numéro appartient à un membre de la collecte. "
                                        "Un membre ne peut pas être payé comme prestataire."})


def assert_vendors_distinct(vendors):
    seen = set()
    for v in vendors:
        k = phone_key(v["phone"])
        if k in seen:
            raise ValidationError({"vendors": "Deux prestataires ne peuvent pas avoir le même numéro."})
        seen.add(k)


# ---------------------------------------------------------------------------
# 2. Justificatifs : seulement des images ou des PDF de taille raisonnable
# ---------------------------------------------------------------------------
ALLOWED_PROOF = {
    b"%PDF": "application/pdf",
    b"\x89PNG": "image/png",
    b"\xff\xd8\xff": "image/jpeg",
}
MAX_PROOF_BYTES = 5 * 1024 * 1024


def validate_proof(f):
    if f is None:
        return
    if f.size > MAX_PROOF_BYTES:
        raise ValidationError({"proof": "Justificatif trop lourd (5 Mo maximum)."})
    head = f.read(8)
    f.seek(0)
    if not any(head.startswith(sig) for sig in ALLOWED_PROOF):
        raise ValidationError({"proof": "Format refusé : envoie une photo (JPG, PNG) ou un PDF."})


# ---------------------------------------------------------------------------
# 3. Authentification : jetons qui expirent, limitation des tentatives
# ---------------------------------------------------------------------------
class ExpiringTokenAuthentication(TokenAuthentication):
    """Un jeton volé ne sert pas indéfiniment : il expire après TOKEN_TTL_HOURS (7 jours par défaut)."""

    def authenticate_credentials(self, key):
        user, token = super().authenticate_credentials(key)
        if token.created < timezone.now() - timedelta(hours=settings.TOKEN_TTL_HOURS):
            token.delete()
            raise AuthenticationFailed("Session expirée, reconnecte-toi.")
        return user, token


class LoginThrottle(AnonRateThrottle):
    scope = "login"


class RegisterThrottle(AnonRateThrottle):
    scope = "register"


class MoneyThrottle(UserRateThrottle):
    scope = "money"


class LoginAccountThrottle(AnonRateThrottle):
    """Limite les essais de mot de passe sur un même compte, quelle que soit l'adresse IP de l'attaquant."""
    scope = "login_account"

    def get_cache_key(self, request, view):
        ident = str(request.data.get("identifier", "")).strip().lower()
        if not ident:
            return None
        return self.cache_format % {"scope": self.scope, "ident": phone_key(ident) or ident}
