from django.contrib.admin.utils import model_format_dict


class ActionLocationMixin:
    def _super_response_action(self, request, queryset, action_location):
        """Call Django's version-specific ``response_action`` signature."""
        if action_location is None:
            return super().response_action(request, queryset)
        return super().response_action(
            request,
            queryset,
            action_location=action_location,
        )

    def _get_actions_for_location(self, request, action_location):
        """Return actions using the Django 6.0 or 6.1 call signature."""
        if action_location is None:
            return self.get_actions(request)
        return self.get_actions(request, action_location=action_location)

    def _get_action_choices_for_location(self, request, action_location):
        """Build choices for the action location without tuple-only assumptions."""
        if action_location is None or getattr(action_location, "value", None) == "CHANGE_LIST":
            return self.get_action_choices(request)

        choices = [("", "---------")]
        for action in self._get_actions_for_location(request, action_location).values():
            _func, name, description = self._action_parts(action, action_location)
            try:
                description = str(description) % model_format_dict(self.opts)
            except (KeyError, TypeError, ValueError):
                description = str(description)
            choices.append((name, description))
        return choices

    @staticmethod
    def _action_parts(action, action_location=None):
        """Normalize Django 6.0 action tuples and Django 6.1 Action objects."""
        if not hasattr(action, "func"):
            return action

        description = action.description
        if action_location is None or getattr(action_location, "value", None) == "CHANGE_LIST":
            description = action.plural_description
        return action.func, action.name, description

    @classmethod
    def _action_func(cls, action):
        return cls._action_parts(action)[0]

    @staticmethod
    def _serialize_action_location(action_location):
        return getattr(action_location, "value", None)

    @staticmethod
    def _deserialize_action_location(value):
        if not value:
            return None
        from django.contrib.admin import options

        action_location_type = getattr(options, "ActionLocation", None)
        if action_location_type is None:
            return None
        try:
            return action_location_type(value)
        except ValueError:
            return None
