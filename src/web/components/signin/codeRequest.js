export function codeRequest(email, next) {
  const eventDestination = new URL(next, "https://releviz.invalid");
  const eventCode =
    eventDestination.pathname === "/event"
      ? eventDestination.searchParams.get("code")
      : "";
  return {
    email,
    next,
    ...(eventCode
      ? { source: "event_registration", event: eventCode }
      : { source: "login" }),
  };
}
