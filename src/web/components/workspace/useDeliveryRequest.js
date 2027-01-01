import { useCallback, useEffect, useState } from "react";

function deliveryStorageKey(eventCode) {
  return `releviz.delivery-request.${eventCode}`;
}

// The run the organizer dismissed. The roster listing names the most recent
// run on every load, whatever its state, so without this the card would be
// back after the next search, save or live-sync pass.
function dismissedDeliveryKey(eventCode) {
  return `releviz.delivery-request.${eventCode}.dismissed`;
}

function readDismissedDeliveryId(eventCode) {
  return window.sessionStorage.getItem(dismissedDeliveryKey(eventCode));
}

function readStoredDeliveryRequest(eventCode) {
  if (typeof window === "undefined" || !eventCode) return null;
  try {
    return (
      JSON.parse(
        window.sessionStorage.getItem(deliveryStorageKey(eventCode)),
      ) || null
    );
  } catch {
    window.sessionStorage.removeItem(deliveryStorageKey(eventCode));
    return null;
  }
}

export function useDeliveryRequest(event) {
  const [deliveryRequest, setDeliveryRequestState] = useState(null);

  // The latest email run (invitations, reminders, finalization, cancellation)
  // is remembered per event so its progress survives a reload.
  const setDeliveryRequest = useCallback(
    (next) => {
      // A dismissed run stays dismissed; a new run has a new id.
      if (next?.id && next.id === readDismissedDeliveryId(event.code)) return;
      const key = deliveryStorageKey(event.code);
      if (next) window.sessionStorage.setItem(key, JSON.stringify(next));
      else window.sessionStorage.removeItem(key);
      setDeliveryRequestState(next);
    },
    [event.code],
  );

  const dismissDeliveryRequest = useCallback(
    (request) => {
      if (request?.id) {
        window.sessionStorage.setItem(
          dismissedDeliveryKey(event.code),
          request.id,
        );
      }
      setDeliveryRequest(null);
    },
    [event.code, setDeliveryRequest],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      const stored = readStoredDeliveryRequest(event.code);
      if (stored) setDeliveryRequestState(stored);
    }, 0);
    return () => clearTimeout(timer);
  }, [event.code]);

  return { deliveryRequest, setDeliveryRequest, dismissDeliveryRequest };
}
