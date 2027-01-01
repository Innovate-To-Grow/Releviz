const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../..");
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:4100";
const EMAIL_FILE_PATH = process.env.EMAIL_FILE_PATH || "/tmp/releviz-e2e-mail";
const ADMIN_EMAIL = process.env.DJANGO_SUPERUSER_EMAIL || "admin@releviz.local";
const ADMIN_PASSWORD = process.env.DJANGO_SUPERUSER_PASSWORD;
const PYTHON_BIN = process.env.PYTHON_BIN || "python3";
const DAY_MS = 24 * 60 * 60 * 1000;

if (!ADMIN_PASSWORD) {
  throw new Error(
    "DJANGO_SUPERUSER_PASSWORD must be set before running Playwright.",
  );
}

module.exports = {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  BACKEND_URL,
  DAY_MS,
  EMAIL_FILE_PATH,
  PYTHON_BIN,
  ROOT,
};
