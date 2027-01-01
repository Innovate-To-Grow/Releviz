from apps.authn.admin.security import RSAKeypairAdmin
from apps.authn.models import RSAKeypair
from apps.authn.tests.admin_actions.fixtures import _AdminTestBase, _request


class RSAKeypairAdminTests(_AdminTestBase):
    def setUp(self):
        super().setUp()
        self.model_admin = RSAKeypairAdmin(RSAKeypair, self.site)
        public_pem, private_pem = RSAKeypair.generate_keypair()
        self.keypair = RSAKeypair.objects.create(
            name="K1", public_key_pem=public_pem, private_key_pem=private_pem, is_active=True
        )

    def test_get_readonly_fields_for_existing(self):
        fields = self.model_admin.get_readonly_fields(None, obj=self.keypair)
        self.assertIn("private_key_pem", fields)
        self.assertIn("is_active", fields)

    def test_get_readonly_fields_for_new(self):
        fields = self.model_admin.get_readonly_fields(None, obj=None)
        self.assertEqual(fields, ("key_id",))

    def test_get_fieldsets_for_existing(self):
        fieldsets = self.model_admin.get_fieldsets(None, obj=self.keypair)
        self.assertEqual(len(fieldsets), 3)

    def test_get_fieldsets_for_new(self):
        fieldsets = self.model_admin.get_fieldsets(None, obj=None)
        self.assertEqual(len(fieldsets), 1)

    def test_deactivate_keypairs(self):
        request = _request(self.rf, self.admin_user)
        self.model_admin.deactivate_keypairs(request, RSAKeypair.objects.filter(pk=self.keypair.pk))
        self.keypair.refresh_from_db()
        self.assertFalse(self.keypair.is_active)
        self.assertIn("1 keypair(s) deactivated.", self._messages(request))

    def test_retired_keypairs_cannot_be_reactivated_from_admin(self):
        self.keypair.is_active = False
        self.keypair.save(update_fields=["is_active"])

        self.assertNotIn("activate_keypairs", self.model_admin.actions)
        self.assertFalse(hasattr(self.model_admin, "activate_keypairs"))
        self.keypair.refresh_from_db()
        self.assertFalse(self.keypair.is_active)

    def test_regenerate_keys(self):
        old_pub = self.keypair.public_key_pem
        request = _request(self.rf, self.admin_user)
        self.model_admin.regenerate_keys(request, RSAKeypair.objects.filter(pk=self.keypair.pk))
        self.keypair.refresh_from_db()
        replacement = RSAKeypair.objects.get(name=self.keypair.name, is_active=True)
        self.assertEqual(self.keypair.public_key_pem, old_pub)
        self.assertFalse(self.keypair.is_active)
        self.assertNotEqual(replacement.public_key_pem, old_pub)
        self.assertIn("1 keypair(s) regenerated.", self._messages(request))
