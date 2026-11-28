from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from .models import AuditLog, Collecte, Membership, User, Vendor


class FlowTests(APITestCase):
    def setUp(self):
        mk = lambda n, p: User.objects.create_user(phone=p, password="demo1234", full_name=n)
        self.org = mk("Chantal", "+2290166000000")
        self.v1 = mk("Brigitte", "+2290166000001")
        self.v2 = mk("Félix", "+2290166000002")
        self.member = mk("Koffi", "+2290166000003")
        for u in (self.v1, self.v2):
            u.set_pin("1234")
            u.save()
        self.c = Collecte.objects.create(title="Mariage", event_type="Mariage", goal=500_000,
                                         deadline=timezone.localdate() + timedelta(days=5), organizer=self.org)
        Membership.objects.create(collecte=self.c, user=self.org, role="organizer")
        Membership.objects.create(collecte=self.c, user=self.v1, role="validator")
        Membership.objects.create(collecte=self.c, user=self.v2, role="validator")
        Membership.objects.create(collecte=self.c, user=self.member, role="member")
        self.vendor = Vendor.objects.create(collecte=self.c, service="Traiteur", holder_name="AGBO Jean",
                                            operator="MTN", phone="+2290166112233", budget=100_000)

    def as_(self, u):
        self.client.force_authenticate(u)

    def pay(self, u, amount, phone="0166000003"):
        self.as_(u)
        return self.client.post(f"/api/collectes/{self.c.id}/contributions",
                                {"amount": amount, "operator": "MTN", "phone": phone}, format="json")

    def test_contribution_updates_board(self):
        self.assertEqual(self.pay(self.member, 120_000).status_code, 201)
        self.as_(self.org)
        d = self.client.get(f"/api/collectes/{self.c.id}").json()
        self.assertEqual(d["stats"]["collected"], 120_000)
        self.assertEqual(d["vendors"][0]["state"], "ready")

    def test_sandbox_refusal(self):
        self.assertEqual(self.pay(self.member, 5_000, phone="0166000013").status_code, 400)

    def test_payout_needs_two_validators(self):
        self.pay(self.member, 120_000)
        self.as_(self.org)
        p = self.client.post(f"/api/collectes/{self.c.id}/payouts", {"vendor_id": self.vendor.id}).json()
        # L'organisateur ne peut pas approuver
        self.assertEqual(self.client.post(f"/api/payouts/{p['id']}/decide", {"decision": "approve"}, format="json").status_code, 403)
        self.as_(self.v1)
        r = self.client.post(f"/api/payouts/{p['id']}/decide", {"decision": "approve", "pin": "1234"}, format="json").json()
        self.assertEqual(r["status"], "pending")
        self.as_(self.v2)
        r = self.client.post(f"/api/payouts/{p['id']}/decide", {"decision": "approve", "pin": "1234"}, format="json").json()
        self.assertEqual(r["status"], "transferred")

    def test_cannot_withdraw_more_than_available(self):
        self.pay(self.member, 50_000)
        self.as_(self.org)
        r = self.client.post(f"/api/collectes/{self.c.id}/payouts", {"vendor_id": self.vendor.id})
        self.assertEqual(r.status_code, 400)

    def test_outsider_cannot_see_collecte(self):
        outsider = User.objects.create_user(phone="+2290199999999", password="x" * 8, full_name="X")
        self.as_(outsider)
        self.assertEqual(self.client.get(f"/api/collectes/{self.c.id}").status_code, 403)

    def test_audit_log_is_immutable(self):
        log = AuditLog.log("test", "Test")
        log.label = "modifié"
        with self.assertRaises(PermissionError):
            log.save()
        with self.assertRaises(PermissionError):
            log.delete()

    def test_approval_requires_pin_and_locks_after_5_failures(self):
        self.pay(self.member, 120_000)
        self.as_(self.org)
        p = self.client.post(f"/api/collectes/{self.c.id}/payouts", {"vendor_id": self.vendor.id}).json()
        self.as_(self.v1)
        url = f"/api/payouts/{p['id']}/decide"
        self.assertEqual(self.client.post(url, {"decision": "approve"}, format="json").status_code, 400)
        for _ in range(4):
            self.client.post(url, {"decision": "approve", "pin": "0000"}, format="json")
        # Le bon code est refusé pendant le blocage, et le blocage est tracé dans l'audit.
        r = self.client.post(url, {"decision": "approve", "pin": "1234"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Réessaie", r.json()["pin"])
        self.assertTrue(AuditLog.objects.filter(action="pin_locked").exists())

    def test_initial_vendors_need_validator_approval(self):
        self.as_(self.org)
        r = self.client.post("/api/collectes", {
            "title": "Baptême", "event_type": "Baptême", "goal": 100_000,
            "deadline": str(timezone.localdate() + timedelta(days=5)), "mode": "event", "share_type": "free",
            "required_approvals": 2,
            "vendors": [{"service": "Traiteur", "holder_name": "AGBO Jean", "operator": "MTN", "phone": "0166554433", "budget": 50_000}],
            "members": [{"user_id": self.v1.id, "role": "validator"}, {"user_id": self.v2.id, "role": "validator"}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        vendor = Vendor.objects.get(collecte_id=r.json()["id"])
        self.assertFalse(vendor.approved)
        # L'organisateur ne peut pas approuver son propre bénéficiaire.
        self.assertEqual(self.client.post(f"/api/vendors/{vendor.id}/approve", {}, format="json").status_code, 403)
        for v in (self.v1, self.v2):
            self.as_(v)
            self.assertEqual(self.client.post(f"/api/vendors/{vendor.id}/approve", {"pin": "1234"}, format="json").status_code, 200)
        vendor.refresh_from_db()
        self.assertTrue(vendor.approved)

    def test_service_fee_and_failed_payment_traced(self):
        r = self.pay(self.member, 25_000).json()
        self.assertEqual(r["fee"], 250)
        self.as_(self.org)
        self.assertEqual(self.client.get(f"/api/collectes/{self.c.id}").json()["stats"]["collected"], 25_000)
        self.assertEqual(self.pay(self.member, 5_000, phone="0166000013").status_code, 400)
        self.assertTrue(AuditLog.objects.filter(action="contribution_failed").exists())


class FraudTests(FlowTests):
    """Reprend le même jeu de données que FlowTests."""
    def test_member_cannot_be_vendor_at_creation(self):
        self.as_(self.org)
        body = {
            "title": "Fête", "event_type": "Anniversaire", "goal": 100_000,
            "deadline": str(timezone.localdate() + timedelta(days=5)), "mode": "event", "share_type": "free",
            "vendors": [{"service": "Traiteur", "holder_name": "X", "operator": "MTN", "phone": "+229 01 66 00 00 01", "budget": 50_000}],
            "members": [{"user_id": self.v1.id, "role": "validator"}, {"user_id": self.v2.id, "role": "validator"}],
        }
        r = self.client.post("/api/collectes", body, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("membre", str(r.json()))
        # Le propre numéro de l'organisateur, même écrit autrement, est refusé.
        body["vendors"][0]["phone"] = "66000000"
        self.assertEqual(self.client.post("/api/collectes", body, format="json").status_code, 400)
        self.assertTrue(AuditLog.objects.filter(action="fraud_blocked").exists())

    def test_member_cannot_be_added_as_vendor(self):
        self.as_(self.org)
        r = self.client.post(f"/api/collectes/{self.c.id}/vendors",
                             {"service": "DJ", "holder_name": "Koffi", "operator": "MTN", "phone": "0166000003", "budget": 10_000}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_payout_blocked_if_vendor_number_joins(self):
        self.pay(self.member, 120_000)
        intruder = User.objects.create_user(phone="+2290166112233", password="x" * 10, full_name="Intrus")
        self.as_(intruder)
        self.client.post(f"/api/join/{self.c.slug}")
        self.assertTrue(AuditLog.objects.filter(action="fraud_alert").exists())
        self.as_(self.org)
        r = self.client.post(f"/api/collectes/{self.c.id}/payouts", {"vendor_id": self.vendor.id})
        self.assertEqual(r.status_code, 400)

    def test_proof_must_be_image_or_pdf(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.pay(self.member, 120_000)
        self.as_(self.org)
        bad = SimpleUploadedFile("x.html", b"<script>alert(1)</script>", content_type="image/png")
        r = self.client.post(f"/api/collectes/{self.c.id}/payouts", {"vendor_id": self.vendor.id, "mode": "manual", "proof": bad})
        self.assertEqual(r.status_code, 400)

    def test_contribution_ceiling(self):
        self.assertEqual(self.pay(self.member, 50_000_000).status_code, 400)


class IdempotencyTests(FlowTests):
    def test_same_key_never_charges_twice(self):
        self.as_(self.member)
        body = {"amount": 25_000, "operator": "MTN", "phone": "0166000003", "idempotency_key": "abc-123"}
        r1 = self.client.post(f"/api/collectes/{self.c.id}/contributions", body, format="json")
        r2 = self.client.post(f"/api/collectes/{self.c.id}/contributions", body, format="json")
        self.assertEqual(r1.json()["reference"], r2.json()["reference"])
        self.assertEqual(self.c.contributions.count(), 1)


class ContributorTotalsTests(FlowTests):
    def test_one_line_per_person_and_anonymous_kept_apart(self):
        self.pay(self.member, 10_000)
        self.pay(self.member, 15_000)
        self.as_(self.member)
        self.client.post(f"/api/collectes/{self.c.id}/contributions",
                         {"amount": 5_000, "operator": "MTN", "phone": "0166000003", "anonymous": True}, format="json")
        self.as_(self.org)
        rows = self.client.get(f"/api/collectes/{self.c.id}").json()["contributors"]
        self.assertEqual([(r["name"], r["amount"], r["count"]) for r in rows], [("Koffi", 25_000, 2), ("Anonyme", 5_000, 1)])
        # Le contributeur, lui, voit tout son cumul sur sa propre ligne.
        self.as_(self.member)
        rows = self.client.get(f"/api/collectes/{self.c.id}").json()["contributors"]
        self.assertEqual([(r["name"], r["amount"]) for r in rows], [("Koffi", 30_000)])
