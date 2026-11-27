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
        r = self.client.post(f"/api/payouts/{p['id']}/decide", {"decision": "approve"}, format="json").json()
        self.assertEqual(r["status"], "pending")
        self.as_(self.v2)
        r = self.client.post(f"/api/payouts/{p['id']}/decide", {"decision": "approve"}, format="json").json()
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
