"""Passerelle mobile money.

Le MVP fonctionne en mode test (sandbox) : aucun vrai argent ne circule.
Pour brancher FedaPay ou KkiaPay, implémenter une classe avec les mêmes
méthodes (collect, transfer, lookup_holder) et la sélectionner via
PAYMENT_PROVIDER. Les clés restent côté serveur.
"""
import hashlib
import secrets

from django.conf import settings

SANDBOX_NAMES = ["AGBO Jean", "HOUNKPATIN Rose", "DOSSOU Marc", "ADJOVI Paul", "KPOGNON Awa", "SOGLO Line"]


class PaymentError(Exception):
    pass


class SandboxGateway:
    name = "sandbox"

    def collect(self, *, amount, operator, phone, description):
        """Débit du participant. En sandbox, un numéro se terminant par 13 échoue (pour tester)."""
        if phone.replace(" ", "").endswith("13"):
            return {"ok": False, "ref": "", "message": "Paiement refusé par l'opérateur (test)."}
        return {"ok": True, "ref": "SBX-IN-" + secrets.token_hex(4).upper(), "message": "OK"}

    def transfer(self, *, amount, operator, phone, description):
        """Virement vers le numéro du prestataire ; il reçoit un SMS de confirmation."""
        return {"ok": True, "ref": "SBX-OUT-" + secrets.token_hex(4).upper(), "message": "SMS envoyé"}

    def lookup_holder(self, *, operator, phone):
        """Nom du titulaire du compte mobile money (affiché avant validation)."""
        digits = "".join(c for c in phone if c.isdigit())
        if len(digits) < 8:
            raise PaymentError("Numéro invalide")
        idx = int(hashlib.sha1(f"{operator}{digits}".encode()).hexdigest(), 16) % len(SANDBOX_NAMES)
        return SANDBOX_NAMES[idx]


def get_gateway():
    if settings.PAYMENT_PROVIDER == "sandbox":
        return SandboxGateway()
    raise PaymentError(f"Agrégateur « {settings.PAYMENT_PROVIDER} » non configuré.")
