from django.contrib.auth.backends import ModelBackend
from django.db.models import Q

from .models import User


def normalize_phone(value):
    v = (value or "").replace(" ", "").replace(".", "").replace("-", "")
    if v and not v.startswith("+") and v.isdigit():
        v = "+229" + v[-10:] if len(v) <= 10 else "+" + v
    return v


class PhoneOrEmailBackend(ModelBackend):
    """Connexion par téléphone ou e-mail."""

    def authenticate(self, request, username=None, password=None, phone=None, **kwargs):
        ident = (phone or username or "").strip()
        if not ident or not password:
            return None
        q = Q(email__iexact=ident) if "@" in ident else Q(phone=normalize_phone(ident))
        user = User.objects.filter(q).first()
        if user and user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None
