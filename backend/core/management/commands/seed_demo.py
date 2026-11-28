"""Données de démo : « Mariage de Chantal » et quelques autres collectes.

    python manage.py seed_demo          # ajoute les données
    python manage.py seed_demo --reset  # vide la base d'abord
"""
import random
from datetime import timedelta

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.utils import timezone

from core import services
from core.models import Collecte, Membership, User, Vendor

PASSWORD = "demo1234"

PEOPLE = [
    ("Chantal A.", "+2290166000000", "chantal@email.bj", "MTN", "0166000000"),
    ("Tante Brigitte", "+2290166000001", "", "MTN", "0166000001"),
    ("Tonton Félix", "+2290197000002", "", "MOOV", "0197000002"),
    ("Koffi A.", "+2290166000003", "", "MTN", "0166000003"),
    ("Koffi M.", "+2290169000004", "", "MTN", "0169000004"),
    ("Aïcha D.", "+2290190000005", "", "CELTIIS", "0190000005"),
    ("Rodrigue H.", "+2290166000006", "", "MTN", "0166000006"),
    ("Mireille S.", "+2290197000007", "", "MOOV", "0197000007"),
    ("Ulrich K.", "+2290166000008", "", "MTN", "0166000008"),
    ("Grâce T.", "+2290169000009", "", "MTN", "0169000009"),
    ("Sèna Z.", "+2290190000010", "", "CELTIIS", "0190000010"),
    ("Paulin G.", "+2290166000011", "", "MTN", "0166000011"),
    ("Edwige N.", "+2290197000012", "", "MOOV", "0197000012"),
]


DEMO_PIN = "1234"


class Command(BaseCommand):
    help = "Charge les données de démonstration"

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true")

    def handle(self, *args, reset=False, **kw):
        if reset:
            call_command("flush", interactive=False)
        if User.objects.filter(phone=PEOPLE[0][1]).exists():
            self.stdout.write(self.style.WARNING("Données déjà présentes (utilise --reset)."))
            return
        random.seed(7)
        today = timezone.localdate()
        u = {}
        for name, phone, email, op, num in PEOPLE:
            u[name] = User.objects.create_user(phone=phone, password=PASSWORD, full_name=name, email=email,
                                               momo_operator=op, momo_number=num, default_operator=op)
            u[name].set_pin(DEMO_PIN)
            u[name].save(update_fields=["pin_hash"])
        User.objects.create_superuser(phone="+2290100000000", password="admin1234", full_name="Admin Kolekt")
        chantal, brigitte, felix = u["Chantal A."], u["Tante Brigitte"], u["Tonton Félix"]
        others = [u[p[0]] for p in PEOPLE[3:]]

        def make(title, etype, goal, organizer, members, deadline, mode="event", share=None, vendors=(), validators=(), expected=None, description=""):
            c = Collecte.objects.create(title=title, description=description, event_type=etype, goal=goal, deadline=deadline, mode=mode,
                                        share_type="suggested", share_amount=share, organizer=organizer,
                                        expected_participants=expected)
            Membership.objects.create(collecte=c, user=organizer, role="organizer")
            for m in members:
                Membership.objects.get_or_create(collecte=c, user=m, defaults={"role": "validator" if m in validators else "member"})
            for i, (svc, holder, op, phone, budget) in enumerate(vendors):
                v = Vendor.objects.create(collecte=c, service=svc, holder_name=holder, operator=op, phone=phone, budget=budget, position=i)
                # Les validateurs ont vérifié chaque bénéficiaire avant tout paiement.
                for val in validators:
                    services.approve_vendor(v, val)
            return c

        def pay(c, user, amount, anonymous=False):
            services.record_contribution(c, user, amount, user.momo_operator, "+229" + user.momo_number, anonymous)

        # 1. Mariage de Chantal — Chantal organise
        mariage = make(
            "Mariage de Chantal", "Mariage", 500_000, chantal, [brigitte, felix, *others], today + timedelta(days=6),
            share=25_000, expected=40, validators=[brigitte, felix],
            description="Chantal et Romuald se marient le samedi 5 décembre à Cotonou. Chacun participe pour la salle, "
                        "le traiteur et la décoration ; l'argent va directement aux prestataires après l'accord de Tante Brigitte et Tonton Félix.",
            vendors=[("Salle de fête", "HOUNKPATIN Rose", "MOOV", "+2290197000000", 200_000),
                     ("Traiteur", "AGBO Jean", "MTN", "+2290166112244", 150_000),
                     ("Décoration", "DOSSOU Marc", "MTN", "+2290169000000", 80_000)],
        )
        for who, amt in [(brigitte, 50_000), (felix, 50_000), (others[0], 25_000), (others[2], 25_000), (others[3], 50_000),
                         (others[4], 25_000), (others[5], 25_000), (others[6], 50_000), (others[7], 25_000, ), (others[8], 25_000)]:
            pay(mariage, who, amt, anonymous=(who == others[5]))
        salle = mariage.vendors.get(service="Salle de fête")
        p = services.request_payout(mariage, chantal, salle, 200_000, "MOOV", "transfer", "Acompte salle")
        services.decide_payout(p, brigitte, "approve")
        services.decide_payout(p, felix, "approve")

        # 2. Anniversaire de Papa — Chantal participe et a payé
        anniv = make("Anniversaire de Papa", "Anniversaire", 150_000, others[1], [chantal, brigitte, felix, others[3]],
                     today + timedelta(days=15), validators=[brigitte, felix], share=10_000,
                     vendors=[("Gâteau & traiteur", "ADJOVI Paul", "MTN", "+2290166112233", 90_000)])
        pay(anniv, chantal, 20_000)
        pay(anniv, brigitte, 20_000)
        pay(anniv, others[3], 20_000)

        # 3. Cotisation du quartier — Chantal participe, part à payer
        quartier = make("Cotisation du quartier", "Réunion", 300_000, others[1], [chantal, *others[2:11]],
                        today + timedelta(days=10), mode="simple", share=5_000, expected=12,
                        validators=[others[2], others[3]])
        for w in others[4:10]:
            pay(quartier, w, 10_000)

        # Archives
        for title, etype, goal, org, mem, days in [
            ("Match — terrain synthétique", "Sport", 10_000, others[0], [chantal, others[6], others[7]], 7),
            ("Funérailles famille Dossou", "Funérailles", 780_000, chantal, [brigitte, felix, *others[:6]], 40),
            ("Baptême bébé Ava", "Baptême", 120_000, others[2], [chantal, brigitte, felix], 70),
        ]:
            val = [m for m in mem if m != org][:2]
            c = make(title, etype, goal, org, mem, today - timedelta(days=days), validators=val,
                     vendors=[("Prestataire principal", "SOGLO Line", "MTN", "+2290166554433", goal)])
            payers = [x for x in [org, *mem]]
            share = goal // len(payers)
            for w in payers:
                pay(c, w, share + (goal - share * len(payers) if w == payers[0] else 0))
            pv = services.request_payout(c, org, c.vendors.first(), goal, "MTN", "transfer")
            for vv in val:
                pv.refresh_from_db()
                if pv.status == "pending":
                    services.decide_payout(pv, vv, "approve")
            services.close_collecte(c, org)
            Collecte.objects.filter(pk=c.pk).update(closed_at=timezone.now() - timedelta(days=days))

        self.stdout.write(self.style.SUCCESS(
            "Démo chargée. Connexion : +229 01 66 00 00 00 / demo1234 (Chantal), code PIN 1234 pour tous. Admin : +229 01 00 00 00 00 / admin1234"
        ))
