import { useEffect, useRef, useState } from "react";
import { fetchTempAccessSession, openTempAccess } from "@/lib/api/tempAccess";
import { replaceUrl } from "@/lib/shared/navigation";
import {
  readStoredInvitation,
  storeInvitation,
  forgetInvitation,
} from "@/components/temporaryAccess/session/invitation";

const OPEN_THROTTLED_MESSAGE =
  "Too many attempts. Wait a moment and try again.";
const OPEN_FAILED_MESSAGE =
  "We could not open your invitation. Check your connection and try again.";
const NO_INVITATION = { code: "", token: "" };

export function useInvitationLink({
  eventCode,
  urlInvitation,
  setPhase,
  applyAccessPayload,
}) {
  const [openError, setOpenError] = useState("");
  const [openAttempt, setOpenAttempt] = useState(0);
  // Keeps the token when session storage is unavailable, so a retry or the
  // re-render after the URL is stripped still opens the same invitation.
  const invitationRef = useRef(NO_INVITATION);
  const openStartedRef = useRef("");

  useEffect(() => {
    if (!eventCode) {
      return;
    }

    const remembered =
      invitationRef.current.code === eventCode
        ? invitationRef.current.token
        : "";
    const token =
      urlInvitation || readStoredInvitation(eventCode) || remembered;
    if (urlInvitation) {
      storeInvitation(eventCode, urlInvitation);
      const url = new URL(window.location.href);
      url.searchParams.delete("invitation");
      replaceUrl(`${url.pathname}${url.search}${url.hash}`);
    }
    let active = true;
    async function start() {
      // An explicit (or just-stored) invitation represents an identity choice.
      // Never let an older same-event cookie silently replace that identity.
      if (token) {
        // React re-runs this effect (Strict Mode, and again once the URL is
        // stripped), so one attempt for one link must send one request. Only
        // the request that still owns this key may touch state, and it does
        // not depend on this run staying mounted.
        const requestKey = `${eventCode}:${token}:${openAttempt}`;
        if (openStartedRef.current === requestKey) return;
        openStartedRef.current = requestKey;
        invitationRef.current = { code: eventCode, token };
        setPhase("opening");
        try {
          const payload = await openTempAccess({
            code: eventCode,
            invitationToken: token,
          });
          if (openStartedRef.current !== requestKey) return;
          applyAccessPayload(payload);
          forgetInvitation(eventCode);
          invitationRef.current = NO_INVITATION;
        } catch (error) {
          if (openStartedRef.current !== requestKey) return;
          if (error.status === 404) {
            setPhase("inactive");
            return;
          }
          setOpenError(
            error.status === 429 ? OPEN_THROTTLED_MESSAGE : OPEN_FAILED_MESSAGE,
          );
          setPhase("open-failed");
        }
        return;
      }

      try {
        const payload = await fetchTempAccessSession(eventCode);
        if (!active) return;
        applyAccessPayload(payload);
        return;
      } catch {
        if (!active) return;
      }

      setPhase("unavailable");
    }
    void start();
    return () => {
      active = false;
    };
  }, [applyAccessPayload, eventCode, openAttempt, urlInvitation, setPhase]);

  return {
    openError,
    retryOpening: () => setOpenAttempt((attempt) => attempt + 1),
  };
}
