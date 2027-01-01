#!/usr/bin/env python3
"""Drive 1,000 schedule writes through HTTP with 100-way concurrency.

Use ``prepare_scale_scenario.py`` first.  This runner only targets loopback by
default, fixes the request paths, validates the fixture shape, and requires an
exact event-code confirmation before issuing writes.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from urllib.parse import urlencode, urlparse

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from scripts.perf.http_requests import load_manifest, measure_roster, request_json, submit_schedules
from scripts.perf.runtime import LOOPBACK_HOSTS
from scripts.perf.scale_data import PARTICIPANT_TOTAL as EXPECTED_PARTICIPANTS


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Measure roster reads and 1,000 HTTP writes at 100-way concurrency."
    )
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--base-url", default="http://127.0.0.1:4100")
    parser.add_argument("--event-code", required=True)
    parser.add_argument(
        "--confirm-code",
        required=True,
        help="Must exactly match --event-code before any schedule writes are sent.",
    )
    parser.add_argument("--request-count", type=int, default=EXPECTED_PARTICIPANTS)
    parser.add_argument("--concurrency", type=int, default=100)
    parser.add_argument("--roster-reads", type=int, default=20)
    parser.add_argument("--timeout-seconds", type=float, default=30.0)
    parser.add_argument("--freshness-timeout-seconds", type=float, default=10.0)
    parser.add_argument("--assert-roster-p95-ms", type=float, default=3_000.0)
    parser.add_argument("--assert-write-p95-ms", type=float, default=2_000.0)
    parser.add_argument("--allow-remote", action="store_true")
    parser.add_argument("--skip-results-freshness", action="store_true")
    parser.add_argument("--delete-manifest-on-success", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    args.event_code = args.event_code.strip().upper()
    if args.confirm_code.strip().upper() != args.event_code:
        parser.error("--confirm-code must exactly match --event-code")
    parsed_url = urlparse(args.base_url)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.hostname:
        parser.error("--base-url must be an absolute http(s) URL")
    if parsed_url.hostname not in LOOPBACK_HOSTS and not args.allow_remote:
        parser.error("remote targets require --allow-remote")
    if args.request_count < 1 or args.request_count > EXPECTED_PARTICIPANTS:
        parser.error(f"--request-count must be between 1 and {EXPECTED_PARTICIPANTS}")
    if args.concurrency < 1 or args.concurrency > 100:
        parser.error("--concurrency must be between 1 and 100")
    if args.roster_reads < 0 or args.roster_reads > 100:
        parser.error("--roster-reads must be between 0 and 100")
    if args.timeout_seconds <= 0 or args.timeout_seconds > 300:
        parser.error("--timeout-seconds must be between 0 and 300")
    if args.freshness_timeout_seconds <= 0 or args.freshness_timeout_seconds > 120:
        parser.error("--freshness-timeout-seconds must be between 0 and 120")
    return args


def wait_for_fresh_results(args: argparse.Namespace, manifest: dict) -> dict:
    query = urlencode({"code": args.event_code})
    url = f"{args.base_url.rstrip('/')}/events/results?{query}"
    token = manifest["organizer"]["accessToken"]
    started = time.perf_counter()
    deadline = started + args.freshness_timeout_seconds
    last_payload = {}
    polls = 0
    while time.perf_counter() < deadline:
        status, payload, _elapsed = request_json(
            method="GET",
            url=url,
            access_token=token,
            timeout=args.timeout_seconds,
        )
        polls += 1
        last_payload = payload
        if (
            status == 200
            and payload.get("status") == "fresh"
            and payload.get("requestedRevision") == payload.get("computedRevision")
        ):
            return {
                "fresh": True,
                "secondsAfterLastWrite": round(time.perf_counter() - started, 3),
                "polls": polls,
                "requestedRevision": payload.get("requestedRevision"),
                "computedRevision": payload.get("computedRevision"),
            }
        time.sleep(0.25)
    return {
        "fresh": False,
        "secondsAfterLastWrite": round(time.perf_counter() - started, 3),
        "polls": polls,
        "status": last_payload.get("status"),
        "requestedRevision": last_payload.get("requestedRevision"),
        "computedRevision": last_payload.get("computedRevision"),
        "error": last_payload.get("error") or last_payload.get("lastError", ""),
    }


def main() -> int:
    args = parse_args()
    manifest = load_manifest(args.manifest, args.event_code)
    roster = measure_roster(args, manifest)
    submissions = submit_schedules(args, manifest)
    freshness = None if args.skip_results_freshness else wait_for_fresh_results(args, manifest)
    summary = {
        "eventCode": args.event_code,
        "baseUrl": args.base_url,
        "roster": roster,
        "submissions": submissions,
        "resultsFreshness": freshness,
        "thresholds": {
            "rosterP95Ms": args.assert_roster_p95_ms,
            "writeP95Ms": args.assert_write_p95_ms,
            "resultsFreshnessSeconds": (
                None if args.skip_results_freshness else args.freshness_timeout_seconds
            ),
        },
    }
    failures = []
    if roster is not None:
        if roster["failures"]:
            failures.append(f"{len(roster['failures'])} roster reads failed")
        if roster["p95Ms"] > args.assert_roster_p95_ms:
            failures.append(
                f"roster p95 {roster['p95Ms']}ms exceeded {args.assert_roster_p95_ms}ms"
            )
    if submissions["failureCount"]:
        failures.append(f"{submissions['failureCount']} schedule writes failed")
    if submissions["p95Ms"] > args.assert_write_p95_ms:
        failures.append(f"write p95 {submissions['p95Ms']}ms exceeded {args.assert_write_p95_ms}ms")
    if freshness is not None and not freshness["fresh"]:
        failures.append(f"results were not fresh within {args.freshness_timeout_seconds}s")
    summary["passed"] = not failures
    summary["failureReasons"] = failures

    if args.json:
        print(json.dumps(summary, indent=2, sort_keys=True))
    else:
        if roster is not None:
            print(
                f"Roster first page: p95={roster['p95Ms']:.2f}ms "
                f"max={roster['maximumMs']:.2f}ms failures={len(roster['failures'])}"
            )
        print(
            f"Schedule writes: requests={submissions['requests']} "
            f"concurrency={submissions['concurrency']} p95={submissions['p95Ms']:.2f}ms "
            f"throughput={submissions['throughputPerSecond']:.2f}/s "
            f"failures={submissions['failureCount']}"
        )
        if freshness is not None:
            print(
                "Results freshness: "
                f"fresh={freshness['fresh']} after={freshness['secondsAfterLastWrite']:.3f}s"
            )
        print("PASS" if not failures else f"FAIL: {'; '.join(failures)}")

    if not failures and args.delete_manifest_on_success:
        args.manifest.unlink()
        print(f"Deleted bearer-token manifest {args.manifest}")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
