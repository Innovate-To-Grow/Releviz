from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.authn.models import ContactEmail
from apps.authn.services.account.unsubscribe import build_unsubscribe_url
from apps.authn.services.members.export_vcf import _build_vcard, _escape, _profile_image

Member = get_user_model()


def _member(**kw):
    return Member.objects.create_user(
        password="StrongPass123!",
        first_name=kw.pop("first_name", "A"),
        last_name=kw.pop("last_name", "B"),
        **kw,
    )


class ExportVcfHelperTests(TestCase):
    def test_escape_none_returns_empty(self):
        self.assertEqual(_escape(None), "")

    def test_profile_image_raw_without_data_uri(self):
        payload, mime = _profile_image("rawbase64data")
        self.assertEqual(payload, "rawbase64data")
        self.assertEqual(mime, "")

    def test__build_vcard_uses_email_when_no_name(self):
        member = Member.objects.create_user(password="StrongPass123!", first_name="", last_name="")
        ContactEmail.objects.create(
            member=member, email_address="noname@example.com", email_type="primary", verified=True
        )
        member.refresh_from_db()
        card = _build_vcard(member)
        self.assertIn("noname@example.com", card)

    def test__build_vcard_omits_tel_when_no_phone_present(self):
        member = _member()
        ContactEmail.objects.create(
            member=member, email_address="p@example.com", email_type="primary", verified=True
        )
        member.refresh_from_db()
        card = _build_vcard(member)
        self.assertNotIn("TEL", card)


class UnsubscribeUrlTests(TestCase):
    def test_build_unsubscribe_url_contains_token(self):
        member = _member(is_active=True)
        url = build_unsubscribe_url(member)
        self.assertIn("/unsubscribe-login#token=", url)
