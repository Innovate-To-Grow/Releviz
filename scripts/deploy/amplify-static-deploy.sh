#!/usr/bin/env bash
set -euo pipefail

readonly helper_started_seconds=$SECONDS
readonly AMPLIFY_CANCELLATION_UNCONFIRMED_EXIT_CODE=75

if [ "$#" -ne 3 ]; then
  echo "Usage: amplify-static-deploy.sh <app-id> <branch-name> <static-zip>" >&2
  exit 64
fi

app_id="$1"
branch_name="$2"
archive="$3"
target=(--app-id "$app_id" --branch-name "$branch_name")
poll_seconds="${AMPLIFY_POLL_SECONDS:-10}"
timeout_seconds="${AMPLIFY_TIMEOUT_SECONDS:-1800}"
upload_connect_timeout_seconds="${AMPLIFY_UPLOAD_CONNECT_TIMEOUT_SECONDS:-10}"
upload_max_time_seconds="${AMPLIFY_UPLOAD_MAX_TIME_SECONDS:-300}"
upload_retry_max_time_seconds="${AMPLIFY_UPLOAD_RETRY_MAX_TIME_SECONDS:-300}"
stop_attempts="${AMPLIFY_STOP_ATTEMPTS:-5}"
cancel_polls_per_attempt="${AMPLIFY_CANCEL_POLLS_PER_ATTEMPT:-12}"
cancel_poll_seconds="${AMPLIFY_CANCEL_POLL_SECONDS:-5}"
job_id=""
deployment_terminal=false

persist_evidence() {
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    printf '%s=%s\n' "$1" "$2" >>"$GITHUB_OUTPUT"
  fi
}

job_status() {
  aws amplify get-job "${target[@]}" --job-id "$job_id" \
    --query "job.summary.status" --output text
}

record_terminal_status() {
  local cancelled=false
  if [ "$1" = "CANCELLED" ]; then
    cancelled=true
  fi
  deployment_terminal=true
  persist_evidence "status" "$1"
  persist_evidence "terminal_confirmed" "true"
  persist_evidence "cancellation_confirmed" "$cancelled"
}

confirm_terminal() {
  case "$1" in
    SUCCEED | FAILED | CANCELLED)
      record_terminal_status "$1"
      echo "Amplify deployment is terminal: branch=${branch_name}, job=${job_id}, status=$1" >&2
      return 0
      ;;
    *) return 1 ;;
  esac
}

stop_and_confirm_terminal() {
  local last_status stop_attempt poll_attempt
  local context="branch=${branch_name}, job=${job_id}"
  for stop_attempt in $(seq 1 "$stop_attempts"); do
    # Read errors during cleanup still require a bounded cancellation attempt.
    last_status="$(job_status 2>/dev/null || true)"
    if confirm_terminal "$last_status"; then
      return 0
    fi

    echo "Requesting Amplify deployment cancellation: $context, attempt=${stop_attempt}/${stop_attempts}" >&2
    if ! aws amplify stop-job "${target[@]}" --job-id "$job_id" >/dev/null; then
      echo "Amplify stop-job request failed; the terminal-status check will be retried." >&2
    fi

    for poll_attempt in $(seq 1 "$cancel_polls_per_attempt"); do
      last_status="$(job_status 2>/dev/null || true)"
      if confirm_terminal "$last_status"; then
        return 0
      fi
      echo "Waiting for Amplify deployment terminal status: $context, status=${last_status:-UNKNOWN}, cancellation_attempt=${stop_attempt}/${stop_attempts}, poll=${poll_attempt}/${cancel_polls_per_attempt}" >&2
      sleep "$cancel_poll_seconds"
    done
  done

  persist_evidence "status" "${last_status:-UNKNOWN}"
  persist_evidence "terminal_confirmed" "false"
  persist_evidence "cancellation_confirmed" "false"
  echo "::error title=Amplify cancellation unconfirmed::Could not confirm a terminal status for $context, last_status=${last_status:-UNKNOWN}. Do not start a retry or rollback job on this branch." >&2
  return 1
}

stop_incomplete_deployment() {
  local exit_code=$?
  trap - EXIT INT TERM
  if [ "$exit_code" -ne 0 ] && [ -n "$job_id" ] && [ "$deployment_terminal" != "true" ]; then
    echo "Handling incomplete Amplify deployment: branch=${branch_name}, job=${job_id}, original_exit=${exit_code}" >&2
    if ! stop_and_confirm_terminal; then
      exit "$AMPLIFY_CANCELLATION_UNCONFIRMED_EXIT_CODE"
    fi
  fi
  exit "$exit_code"
}

trap stop_incomplete_deployment EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if ! [[ "$app_id" =~ ^d[a-z0-9]+$ ]]; then
  echo "Amplify app ID must match d[a-z0-9]+." >&2
  exit 64
fi
if [ -z "$branch_name" ]; then
  echo "Amplify branch name must not be empty." >&2
  exit 64
fi
if [ ! -f "$archive" ]; then
  echo "Amplify static archive does not exist: $archive" >&2
  exit 66
fi
for seconds in "$poll_seconds" "$timeout_seconds" "$upload_connect_timeout_seconds" \
  "$upload_max_time_seconds" "$upload_retry_max_time_seconds" "$stop_attempts" \
  "$cancel_polls_per_attempt" "$cancel_poll_seconds"; do
  if ! [[ "$seconds" =~ ^[1-9][0-9]*$ ]]; then
    echo "Amplify polling, upload timeout, and cancellation values must be positive integers." >&2
    exit 64
  fi
done
if ((10#$upload_connect_timeout_seconds > 10#$upload_max_time_seconds)); then
  echo "Amplify upload connect timeout must not exceed the upload maximum time." >&2
  exit 64
fi
if ((10#$upload_max_time_seconds > 10#$timeout_seconds)) ||
  ((10#$upload_retry_max_time_seconds > 10#$timeout_seconds - 10#$upload_max_time_seconds)); then
  echo "Amplify upload maximum and retry time must fit within the overall timeout." >&2
  exit 64
fi

readonly deadline=$((helper_started_seconds + 10#$timeout_seconds))

ensure_time_remaining() {
  if ((SECONDS >= deadline)); then
    echo "Timed out before ${1}: branch=${branch_name}, job=${job_id:-not-created}" >&2
    return 1
  fi
}

unzip -tq "$archive" >/dev/null
ensure_time_remaining "creating the Amplify deployment"
deployment="$(aws amplify create-deployment "${target[@]}" --output json)"
job_id="$(jq -er '.jobId' <<<"$deployment")"
upload_url="$(jq -er '.zipUploadUrl' <<<"$deployment")"
persist_evidence "job_id" "$job_id"
echo "Created Amplify deployment: branch=${branch_name}, job=${job_id}"

ensure_time_remaining "uploading the Amplify artifact"
upload_time_remaining=$((deadline - SECONDS))
if ((10#$upload_max_time_seconds + 10#$upload_retry_max_time_seconds > upload_time_remaining)); then
  echo "Timed out before the bounded Amplify artifact upload could start: branch=${branch_name}, job=${job_id}" >&2
  exit 1
fi

# The presigned URL is intentionally never printed or persisted.
curl --connect-timeout "$upload_connect_timeout_seconds" \
  --fail --max-time "$upload_max_time_seconds" --silent --show-error \
  --retry 5 --retry-all-errors --retry-delay 2 \
  --retry-max-time "$upload_retry_max_time_seconds" \
  --request PUT --header "Content-Type: application/zip" \
  --upload-file "$archive" "$upload_url"

ensure_time_remaining "starting the Amplify deployment"
aws amplify start-deployment "${target[@]}" --job-id "$job_id" >/dev/null

ensure_time_remaining "polling the Amplify deployment"
while ((SECONDS < deadline)); do
  status="$(job_status)"
  case "$status" in
    SUCCEED)
      record_terminal_status "$status"
      echo "Amplify deployment succeeded: branch=${branch_name}, job=${job_id}"
      exit 0
      ;;
    FAILED | CANCELLED)
      record_terminal_status "$status"
      echo "Amplify deployment failed: branch=${branch_name}, job=${job_id}, status=${status}" >&2
      exit 1
      ;;
    CREATED | PENDING | PROVISIONING | RUNNING | CANCELLING)
      sleep "$poll_seconds"
      ;;
    *)
      echo "Unexpected Amplify deployment status: ${status:-empty}" >&2
      exit 1
      ;;
  esac
done

echo "Timed out waiting for Amplify deployment: branch=${branch_name}, job=${job_id}" >&2
exit 1
