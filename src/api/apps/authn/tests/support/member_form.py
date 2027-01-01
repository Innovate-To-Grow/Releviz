"""Collect the active fields from a rendered member form for a test POST."""

from html.parser import HTMLParser


def member_form_fields(html):
    fields: dict[str, str] = {}
    textarea_name: str | None = None
    select_name: str | None = None
    selected_value: str | None = None

    class _FormParser(HTMLParser):
        def handle_starttag(self, tag, attrs):
            nonlocal textarea_name, select_name, selected_value
            attr = dict(attrs)
            name = attr.get("name")
            if tag == "input" and name:
                if attr.get("type") == "checkbox":
                    if "checked" in attr:
                        fields[name] = attr.get("value", "on")
                else:
                    fields.setdefault(name, attr.get("value", ""))
            elif tag == "textarea" and name:
                textarea_name = name
            elif tag == "select" and name:
                select_name = name
            elif tag == "option" and select_name and "selected" in attr:
                selected_value = attr.get("value", "")

        def handle_data(self, data):
            nonlocal textarea_name
            if textarea_name:
                fields.setdefault(textarea_name, data.strip())

        def handle_endtag(self, tag):
            nonlocal textarea_name, select_name, selected_value
            if tag == "textarea":
                textarea_name = None
            elif tag == "select" and select_name:
                if selected_value is not None:
                    fields.setdefault(select_name, selected_value)
                select_name = None
                selected_value = None

    parser = _FormParser()
    parser.feed(html)
    return fields
