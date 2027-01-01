import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthContext";
import { fetchEvent } from "@/lib/api/events";
import { eventValues } from "@/components/eventForm/state/draft";
import { getBrowserTimezone } from "@/components/eventForm/state/timezones";

export function useEventDraft({ editing, inline, initialEvent }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, getToken } = useAuth();
  const eventCode = inline
    ? initialEvent?.code || ""
    : searchParams.get("code") || "";
  const inlineInitialEvent = inline ? initialEvent : null;
  const [values, setValues] = useState(() =>
    eventValues(inlineInitialEvent, {
      defaultDays: [1, 2, 3, 4, 5],
      defaultTimezone:
        inlineInitialEvent?.timezone ||
        (editing ? "UTC" : getBrowserTimezone()),
    }),
  );
  const [dateInput, setDateInput] = useState("");
  const [error, setError] = useState(
    inline && !initialEvent ? "No event was provided for editing." : "",
  );
  const [loadingEvent, setLoadingEvent] = useState(editing && !inline);
  const [eventVersion, setEventVersion] = useState(
    inlineInitialEvent?.version ?? null,
  );
  function changeField(field, value) {
    setValues((current) => ({
      ...current,
      [field]: typeof value === "function" ? value(current[field]) : value,
    }));
  }
  const hydrateFromEvent = useCallback((event) => {
    setValues(eventValues(event, { defaultDays: [], defaultTimezone: "UTC" }));
    setEventVersion(event.version);
  }, []);
  useEffect(() => {
    if (!authLoading && !user) {
      const next = editing
        ? `/edit?code=${encodeURIComponent(eventCode)}`
        : "/create";
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [authLoading, editing, eventCode, user, router]);

  useEffect(() => {
    if (!editing || authLoading || !user) return;
    if (inline) return;
    if (!eventCode) {
      let active = true;
      Promise.resolve().then(() => {
        if (!active) return;
        setError("No event code was provided for editing.");
        setLoadingEvent(false);
      });
      return () => {
        active = false;
      };
    }
    let active = true;
    async function loadEvent() {
      try {
        const token = await getToken();
        const { event } = await fetchEvent(eventCode, token);
        if (!active) return;
        if (event.organizerUserId !== user.id) {
          throw new Error("Only the organizer can edit this event.");
        }
        hydrateFromEvent(event);
      } catch (err) {
        if (active) setError(err.message || "Failed to load the event.");
      } finally {
        if (active) setLoadingEvent(false);
      }
    }
    loadEvent();
    return () => {
      active = false;
    };
  }, [
    editing,
    authLoading,
    eventCode,
    user,
    getToken,
    hydrateFromEvent,
    initialEvent,
    inline,
  ]);
  return {
    user,
    authLoading,
    getToken,
    router,
    eventCode,
    editing,
    inline,
    values,
    changeField,
    dateInput,
    setDateInput,
    loadingEvent,
    error,
    setError,
    eventVersion,
    hydrateFromEvent,
  };
}
