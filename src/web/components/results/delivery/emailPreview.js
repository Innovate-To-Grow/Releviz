export const emailCount = (count) =>
  `${count} ${count === 1 ? "email" : "emails"}`;

export const peopleCount = (count) =>
  `${count} ${count === 1 ? "person" : "people"}`;

// A count from an email preview reply. A reply without one says nothing
// about who would be emailed, so it is an error rather than 0.
export const isCount = (value) => Number.isInteger(value) && value >= 0;

// Whether a reply is the retry review it was asked for. An older server
// answers the retry URL by retrying at once, with no `preview` flag and no
// counts: that reply must not read as "nothing to send".
export function isRetryPreview(reply) {
  return (
    reply?.preview === true &&
    isCount(reply.retryable) &&
    isCount(reply.obsolete)
  );
}

export const RETRY_PREVIEW_FAILED =
  "Unable to check which emails can be sent again.";

// Who an email preview was rendered for, as the note under its envelope.
export function shownFor(sample) {
  const who = sample?.name || sample?.email;
  return who ? `Shown for ${who}.` : null;
}
