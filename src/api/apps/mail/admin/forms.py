from django import forms
from unfold.widgets import UnfoldAdminEmailInputWidget

from apps.mail.models import EmailProviderConfig


class EmailProviderConfigForm(forms.ModelForm):
    class Meta:
        model = EmailProviderConfig
        fields = (
            "name",
            "is_active",
            "from_email",
            "reply_to_email",
        )


class TestEmailForm(forms.Form):
    recipient = forms.EmailField(
        label="Recipient email",
        widget=UnfoldAdminEmailInputWidget(
            attrs={
                "autocomplete": "email",
                "placeholder": "recipient@example.com",
            }
        ),
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        active_provider = EmailProviderConfig.objects.filter(is_active=True).first()
        if active_provider is not None:
            self.fields["recipient"].initial = active_provider.from_email
