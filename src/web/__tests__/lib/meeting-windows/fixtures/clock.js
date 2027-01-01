import { createLocalDateTimeResolver } from "@/lib/shared/time";

export const LA = "America/Los_Angeles";

export const utcResolver = createLocalDateTimeResolver("UTC");

export const laResolver = createLocalDateTimeResolver(LA);

// Locale-stable expectations: build the same Intl output the model builds.

const utcDate = (date) => new Date(`${date}T00:00:00Z`);

export const localeDate = (date, options) =>
  utcDate(date).toLocaleDateString([], { timeZone: "UTC", ...options });

export const localeDateTime = (iso, timeZone, options) =>
  new Date(iso).toLocaleString([], { timeZone, ...options });

export const DATE_LABEL_OPTIONS = {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
};
