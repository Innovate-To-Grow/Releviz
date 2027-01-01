const fs = require("node:fs");
const path = require("node:path");
const { expect, test } = require("@playwright/test");

const ROOT = path.resolve(__dirname, "../../..");

const RESOURCE_AUDIT_MANIFEST = [
  ".github/actions/release-preflight/action.yml",
  ".github/actions/release-scope/action.yml",
  ".github/actions/setup-postgres/action.yml",
  ".github/dependabot.yml",
  ".github/workflows/ci-retry.yml",
  ".github/workflows/ci.yml",
  ".github/workflows/release-backend.yml",
  ".github/workflows/release-frontend.yml",
  ".github/workflows/release.yml",
  ".gitignore",
  ".pre-commit-config.yaml",
  "README.md",
  "docker-compose.e2e.yml",
  "docs/configuration.md",
  "docs/deployment.md",
  "docs/development.md",
  "docs/invitations.md",
  "docs/organizer.md",
  "docs/participants.md",
  "docs/screenshot.png",
  "docs/user-guide.md",
  "package-lock.json",
  "package.json",
  "src/e2e/checks/accessibility.spec.js",
  "src/e2e/checks/overflow.js",
  "src/e2e/checks/phone-email.js",
  "src/e2e/helpers/accessibility.js",
  "src/e2e/playwright.config.js",
  ...require("./deployment-assets"),
  ...require("./backend-assets"),
  ...require("./web-assets"),
];

test.describe("repository resource audit", () => {
  test("all audited resources exist and stay Clerk-free", async () => {
    expect(new Set(RESOURCE_AUDIT_MANIFEST).size).toBe(
      RESOURCE_AUDIT_MANIFEST.length,
    );
    for (const entry of RESOURCE_AUDIT_MANIFEST) {
      const fullPath = path.join(ROOT, entry);
      expect(fs.existsSync(fullPath), entry).toBeTruthy();
      const bytes = fs.readFileSync(fullPath);
      expect(bytes.length, entry).toBeGreaterThan(0);
      const text = bytes.toString("utf8").toLowerCase();
      expect(text, entry).not.toContain("@clerk");
      expect(text, entry).not.toContain("clerk_");
      expect(text, entry).not.toContain("clerk.com");
    }
  });

  test("CI requires an Amplify static export", async () => {
    const ci = fs.readFileSync(
      path.join(ROOT, ".github/workflows/ci.yml"),
      "utf8",
    );
    expect(ci).toContain("Frontend Amplify Static Export");
    expect(ci).toContain("run build:amplify");
    expect(ci).toContain("- frontend-amplify-build");
    expect(ci).toContain('NEXT_E2E_SERVER: "1"');
  });

  test("browser flows run with both durable workers", async () => {
    const config = fs.readFileSync(
      path.join(ROOT, "src/e2e/playwright.config.js"),
      "utf8",
    );
    expect(config).toContain("recompute_event_results --watch");
    expect(config).toContain("dispatch_email_jobs --watch");
    expect(config).toContain("wait: { stdout: /Event results:/ }");
    expect(config).toContain("wait: { stdout: /Email jobs:/ }");
    expect(config).toContain('PYTHONUNBUFFERED: "1"');
    expect(config).toContain('PRINT_EMAILS_TO_TERMINAL: "0"');
    expect(config).toContain('NEXT_E2E_SERVER: "1"');
    const runner = fs.readFileSync(
      path.join(ROOT, "scripts/run-e2e.sh"),
      "utf8",
    );
    expect(runner).toContain('export PYTHON_BIN="$python_bin"');
    expect(runner).toContain("export NEXT_E2E_SERVER=1");
    expect(runner).toContain("export PRINT_EMAILS_TO_TERMINAL=0");
  });

  test("unknown paths render the app 404 page", async ({ page }) => {
    // The e2e frontend is a Next server (`next start`), which answers 404 for
    // app/not-found.js; Amplify reproduces that status through its final
    // catch-all rule, which must follow every 301 redirect rule.
    const response = await page.goto("/this-page-does-not-exist/");
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();

    const terraform = fs.readFileSync(
      path.join(ROOT, "infra/prod/main.tf"),
      "utf8",
    );
    const notFoundRule = terraform.indexOf('source = "/<*>"');
    expect(notFoundRule).toBeGreaterThan(-1);
    expect(notFoundRule).toBeGreaterThan(
      terraform.lastIndexOf('status = "301"'),
    );
  });

  test("API workspace scripts use the relocatable virtualenv interpreter", async () => {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(ROOT, "src/api/package.json"), "utf8"),
    );
    for (const scriptName of [
      "start",
      "test",
      "test:coverage",
      "lint",
      "lint:fix",
      "format",
      "format:check",
    ]) {
      expect(packageJson.scripts[scriptName]).toContain(".venv/bin/python");
    }
    expect(JSON.stringify(packageJson.scripts)).not.toMatch(
      /\.venv\/bin\/(?:coverage|gunicorn)\b/,
    );
  });

  test("frontend static images and admin logo are loadable", async ({
    page,
  }) => {
    for (const asset of [
      "/favicon.ico",
      "/homepage.png",
      "/img/ucmlogo.png",
      "/logo192.png",
      "/logo512.png",
      "/manifest.json",
      "/brand/releviz-logo.png",
      "/brand/releviz-mark.png",
      "/apple-icon.png",
      "/icon.png",
      "/opengraph-image.png",
      "/twitter-image.png",
    ]) {
      const response = await page.goto(asset);
      expect(response?.ok(), asset).toBeTruthy();
    }

    const adminMark = fs.readFileSync(
      path.join(ROOT, "src/api/apps/core/static/images/releviz-mark.png"),
    );
    expect(adminMark.subarray(1, 4).toString("ascii")).toBe("PNG");
  });
});
