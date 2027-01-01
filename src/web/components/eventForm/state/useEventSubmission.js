import { useState, useEffect } from "react";
import { createEvent, updateEvent } from "@/lib/api/events";
import { reloadPage } from "@/lib/shared/navigation";
import {
  validateEvent,
  ERROR_FIELD_ORDER,
  ADVANCED_ERROR_FIELDS,
  focusInvalidField,
} from "@/components/eventForm/state/validation";
import { eventPayload } from "@/components/eventForm/state/draft";

export function useEventSubmission(draft, onSaved, focusRequest) {
  const {
    getToken,
    router,
    eventCode,
    editing,
    inline,
    values,
    setError,
    eventVersion,
    hydrateFromEvent,
  } = draft;
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [resetRequired, setResetRequired] = useState(false);
  const [resetParticipantCount, setResetParticipantCount] = useState(0);
  const [resetConfirmed, setResetConfirmed] = useState(false);
  const [conflictEvent, setConflictEvent] = useState(null);
  const [advancedOpen, setAdvancedOpen] = useState(editing && !inline);
  useEffect(() => {
    if (focusRequest?.field !== "deadline") return;
    const input = document.getElementById("response-deadline");
    if (!input) return;
    if (typeof input.scrollIntoView === "function") {
      input.scrollIntoView({ behavior: "auto", block: "center" });
    }
    input.focus();
  }, [focusRequest]);

  useEffect(() => {
    // Saving disables its own button until the reset is confirmed, so the
    // keyboard lands on the confirmation instead of being dropped.
    if (resetRequired) document.getElementById("reset-confirmed")?.focus();
  }, [resetRequired]);

  const clearFieldError = (fieldName) => {
    setFieldErrors((current) => {
      if (!current[fieldName]) return current;
      const next = { ...current };
      delete next[fieldName];
      return next;
    });
  };
  const handleSubmit = async (submitEvent) => {
    submitEvent?.preventDefault();
    setError("");
    setConflictEvent(null);
    const nextFieldErrors = validateEvent(values);
    setFieldErrors(nextFieldErrors);
    const firstInvalidField = ERROR_FIELD_ORDER.find(
      (fieldName) => nextFieldErrors[fieldName],
    );
    if (firstInvalidField) {
      if (ADVANCED_ERROR_FIELDS.has(firstInvalidField)) {
        setAdvancedOpen(true);
      }
      focusInvalidField(firstInvalidField);
      return;
    }

    setLoading(true);
    try {
      const payload = eventPayload(values, editing);
      const token = await getToken();
      const result = editing
        ? await updateEvent(
            eventCode,
            {
              ...payload,
              expectedVersion: eventVersion,
              resetResponses: resetRequired && resetConfirmed,
            },
            token,
          )
        : await createEvent(payload, token);

      if (inline) {
        await onSaved?.(result);
      } else {
        router.replace(`/event?code=${result.event.code}`);
      }
    } catch (err) {
      if (err.requiresResponseReset) {
        // Not a failure and not a stale version: the confirmation below says
        // what saving again will do.
        setResetRequired(true);
        setResetParticipantCount(err.participantCount || 0);
        return;
      }
      if (err.event) setConflictEvent(err.event);
      setError(
        err.message ||
          (editing ? "Failed to save event" : "Failed to create event"),
      );
    } finally {
      setLoading(false);
    }
  };

  const reloadLatestEvent = () => {
    if (!inline || !conflictEvent) {
      reloadPage();
      return;
    }

    hydrateFromEvent(conflictEvent);
    setConflictEvent(null);
    setResetRequired(false);
    setResetParticipantCount(0);
    setResetConfirmed(false);
    setError("");
  };
  return {
    loading,
    fieldErrors,
    clearFieldError,
    resetRequired,
    resetParticipantCount,
    resetConfirmed,
    setResetConfirmed,
    conflictEvent,
    reloadLatestEvent,
    advancedOpen,
    setAdvancedOpen,
    handleSubmit,
  };
}
