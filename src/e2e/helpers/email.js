const fs = require("node:fs/promises");
const path = require("node:path");
const { EMAIL_FILE_PATH } = require("./environment");

function decodeQuotedPrintable(value) {
  if (!/^Content-Transfer-Encoding:\s*quoted-printable\s*$/im.test(value)) {
    return value;
  }
  const unfolded = value.replace(/=\r?\n/g, "");
  return unfolded.replace(/(?:=[0-9a-f]{2})+/gi, (encoded) => {
    const bytes = encoded
      .slice(1)
      .split("=")
      .map((hex) => Number.parseInt(hex, 16));
    return Buffer.from(bytes).toString("utf8");
  });
}

// The branded template renders the one-time code as its own block, so it
// arrives on a line of its own rather than in a sentence.
function codeFromEmailBody(body) {
  return (
    body
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => /^\d{6}$/.test(line)) || null
  );
}

const VERIFICATION_EMAIL_SUBJECTS = {
  register: "Verify your email - Releviz",
  login: "Your login code - Releviz",
  password_reset: "Password reset code - Releviz",
  account_delete: "Delete account code - Releviz",
};

async function latestVerificationCode(email, afterMs, purpose) {
  const subject = VERIFICATION_EMAIL_SUBJECTS[purpose];
  if (typeof subject !== "string") {
    throw new Error(`Unknown verification email purpose: ${purpose}`);
  }
  const body = await latestEmailFor(email, afterMs, (message) => {
    const messageSubject = message.match(/^Subject:\s*(.+)$/im)?.[1]?.trim();
    return messageSubject === subject && Boolean(codeFromEmailBody(message));
  });
  const code = codeFromEmailBody(body);
  if (!code) throw new Error(`No verification code email found for ${email}`);
  return code;
}

// Every message in the sink addressed to `email` that was written at or after
// `afterMs`, newest file first and, within one file, its last message first.
async function emailsFor(email, afterMs) {
  const normalizedEmail = email.trim().toLowerCase();
  let entries = [];
  try {
    entries = await fs.readdir(EMAIL_FILE_PATH);
  } catch {
    entries = [];
  }

  const found = [];
  for (const entry of entries) {
    const file = path.join(EMAIL_FILE_PATH, entry);
    const stat = await fs.stat(file);
    if (stat.mtimeMs < afterMs) continue;
    const body = await fs.readFile(file, "utf8");
    // Django can append several messages to one file. They share its mtime,
    // so examine the last message first when selecting the latest match.
    const messages = body.split(/\r?\n-{20,}\r?\n/).reverse();
    for (const message of messages) {
      const recipientHeader = message.match(/^To:\s*(.+)$/im)?.[1] || "";
      const recipients = recipientHeader
        .split(",")
        .map((recipient) => recipient.trim().toLowerCase());
      if (!recipients.includes(normalizedEmail)) continue;
      found.push({
        body: decodeQuotedPrintable(message),
        mtimeMs: stat.mtimeMs,
      });
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

async function latestEmailFor(email, afterMs, predicate = () => true) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const match = (await emailsFor(email, afterMs)).find(({ body }) =>
      predicate(body),
    );
    if (match) return match.body;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No matching email found for ${email}`);
}

// The messages already delivered to `email` since `afterMs`, without waiting
// for more: for asserting that an action sent nothing.
async function emailsSentTo(email, afterMs) {
  return (await emailsFor(email, afterMs)).map(({ body }) => body);
}

module.exports = {
  codeFromEmailBody,
  decodeQuotedPrintable,
  emailsSentTo,
  latestEmailFor,
  latestVerificationCode,
};
