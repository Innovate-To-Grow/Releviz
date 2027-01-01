import { safeNextPath } from "@/lib/shared/navigation";

export function completionDestination(value) {
  const destination = safeNextPath(value);
  const url = new URL(destination, "https://releviz.invalid");
  if (url.pathname === "/event" && url.searchParams.get("code")?.trim()) {
    url.searchParams.set("respond", "1");
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function isEventDestination(value) {
  const destination = safeNextPath(value);
  const url = new URL(destination, "https://releviz.invalid");
  return (
    url.pathname === "/event" && Boolean(url.searchParams.get("code")?.trim())
  );
}
