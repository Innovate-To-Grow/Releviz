from django import forms


class Base64ImageWidget(forms.ClearableFileInput):
    """File upload widget that stores the image as a base64-encoded string in a TextField."""

    # releviz-admin-file-input: see admin/css/file-input.css (WebKit file button styling).
    _file_classes = "releviz-admin-file-input block w-full text-sm text-font-default-light dark:text-font-default-dark"

    def __init__(self, attrs=None):
        defaults = {"class": self._file_classes}
        if attrs:
            defaults.update(attrs)
        super().__init__(attrs=defaults)

    def value_from_datadict(self, data, files, name):
        upload = files.get(name)
        if upload:
            import base64

            content_type = getattr(upload, "content_type", "image/png") or "image/png"
            b64 = base64.b64encode(upload.read()).decode("utf-8")
            return f"data:{content_type};base64,{b64}"
        # Check if the clear checkbox was checked
        checkbox_name = self.clear_checkbox_name(name)
        if checkbox_name in data:
            return ""
        return None  # No change

    # noinspection PyUnusedLocal,PyMethodMayBeStatic
    def format_value(self, value):
        # Return None so the default ClearableFileInput doesn't try to treat
        # the base64 string as a FieldFile object.
        return None

    def render(self, name, value, attrs=None, renderer=None):
        from django.utils.html import format_html

        widget_html = super().render(name, None, attrs, renderer)
        # If there's existing base64 data, show a thumbnail preview above the upload control
        if value and isinstance(value, str) and len(value) > 50:
            src = value if value.startswith("data:") else f"data:image/png;base64,{value}"
            preview = format_html(
                '<div class="mb-3 flex items-center gap-4">'
                '<img src="{}" alt="Profile preview"'
                ' class="rounded-default border border-base-200 dark:border-base-700 object-cover"'
                ' style="width:80px;height:80px" />'
                '<span class="text-xs text-font-subtle-light dark:text-font-subtle-dark">Current image</span>'
                "</div>",
                src,
            )
            return format_html("{}{}", preview, widget_html)
        return widget_html
