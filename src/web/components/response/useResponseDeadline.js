import { useState, useEffect } from "react";

export function useResponseDeadline(event) {
  const [deadlineClock, setDeadlineClock] = useState(() => Date.now());
  const responseDeadline = event.responseDeadline
    ? new Date(event.responseDeadline).getTime()
    : Number.NaN;
  const responseDeadlinePassed =
    Number.isFinite(responseDeadline) && deadlineClock >= responseDeadline;
  const responseChangesDisabled =
    event.status !== "active" || responseDeadlinePassed;
  useEffect(() => {
    if (!Number.isFinite(responseDeadline)) return undefined;
    let timer;
    const refreshDeadline = () => {
      const now = Date.now();
      setDeadlineClock(now);
      const remaining = responseDeadline - now;
      if (remaining > 0) {
        timer = window.setTimeout(
          refreshDeadline,
          Math.min(remaining, 2_147_483_647),
        );
      }
    };
    const remaining = responseDeadline - Date.now();
    timer = window.setTimeout(
      refreshDeadline,
      Math.max(0, Math.min(remaining, 2_147_483_647)),
    );
    return () => window.clearTimeout(timer);
  }, [responseDeadline]);
  return responseChangesDisabled;
}
