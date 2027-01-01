const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PYTHON_BIN, ROOT } = require("./environment");

function runBackendCommand(command, ...args) {
  execFileSync(
    PYTHON_BIN,
    [
      path.join(ROOT, "src/api/manage.py"),
      command,
      ...args,
      "--settings=config.settings.e2e",
    ],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        PYTHONPATH: path.join(ROOT, "src/api"),
        DJANGO_SETTINGS_MODULE: "config.settings.e2e",
      },
      stdio: "pipe",
    },
  );
}

function dispatchEmailJobs() {
  runBackendCommand(
    "dispatch_email_jobs",
    "--limit=1000",
    "--concurrency=4",
    "--rate-limit=1000",
  );
}

function recomputeEventResults(eventCode) {
  runBackendCommand("recompute_event_results", `--event-code=${eventCode}`);
}

module.exports = {
  dispatchEmailJobs,
  recomputeEventResults,
  runBackendCommand,
};
