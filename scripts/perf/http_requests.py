"""Roster reads and bounded concurrent submissions for an isolated scale event."""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import statistics
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from scripts.perf.scale_data import (
    PARTICIPANT_TOTAL as EXPECTED_PARTICIPANTS,
)
from scripts.perf.scale_data import (
    SLOT_TOTAL as EXPECTED_SLOTS,
)
from scripts.perf.scale_data import (
    percentile,
)


def load_manifest(path: Path, event_code: str) -> dict:
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest.get("eventCode") != event_code:
        raise RuntimeError("manifest eventCode does not match --event-code")
    if manifest.get("participantCount") != EXPECTED_PARTICIPANTS:
        raise RuntimeError(f"manifest must contain {EXPECTED_PARTICIPANTS} participants")
    if manifest.get("slotCount") != EXPECTED_SLOTS:
        raise RuntimeError(f"manifest must describe {EXPECTED_SLOTS} slots")
    participants = manifest.get("participants")
    if not isinstance(participants, list) or len(participants) != EXPECTED_PARTICIPANTS:
        raise RuntimeError("manifest participant credentials are incomplete")
    if not manifest.get("organizer", {}).get("accessToken"):
        raise RuntimeError("manifest organizer credential is missing")
    return manifest


def request_json(
    *,
    method: str,
    url: str,
    access_token: str,
    timeout: float,
    body: bytes | None = None,
) -> tuple[int, dict, float]:
    headers = {
        "Accept": "application/json",
        "Authorization": f"Bearer {access_token}",
    }
    if body is not None:
        headers["Content-Type"] = "application/json"
    request = Request(url, data=body, headers=headers, method=method)
    started = time.perf_counter()
    try:
        with urlopen(request, timeout=timeout) as response:  # noqa: S310 - guarded URL
            raw = response.read()
            status = response.status
    except HTTPError as exc:
        raw = exc.read()
        status = exc.code
    except URLError as exc:
        return 0, {"error": str(exc)}, time.perf_counter() - started
    elapsed = time.perf_counter() - started
    try:
        payload = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        payload = {"error": raw[:300].decode("utf-8", errors="replace")}
    return status, payload, elapsed


def schedule_body(pattern_index: int, expected_version: int) -> bytes:
    inperson = [((slot * 13 + pattern_index * 17) % 5) / 4 for slot in range(EXPECTED_SLOTS)]
    virtual = [((slot * 7 + pattern_index * 19 + 1) % 5) / 4 for slot in range(EXPECTED_SLOTS)]
    return json.dumps(
        {
            "availabilityInperson": inperson,
            "availabilityVirtual": virtual,
            "submitted": 1,
            "expectedVersion": expected_version,
        },
        separators=(",", ":"),
    ).encode("utf-8")


def measure_roster(args: argparse.Namespace, manifest: dict) -> dict | None:
    if args.roster_reads == 0:
        return None
    query = urlencode({"code": args.event_code, "page": 1, "pageSize": 50})
    url = f"{args.base_url.rstrip('/')}/events/roster?{query}"
    token = manifest["organizer"]["accessToken"]
    durations = []
    failures = []
    for _ in range(args.roster_reads):
        status, payload, elapsed = request_json(
            method="GET",
            url=url,
            access_token=token,
            timeout=args.timeout_seconds,
        )
        durations.append(elapsed)
        if status != 200 or payload.get("pagination", {}).get("total") != EXPECTED_PARTICIPANTS:
            failures.append({"status": status, "error": payload.get("error", "invalid response")})
    return {
        "requests": args.roster_reads,
        "failures": failures,
        "medianMs": round(statistics.median(durations) * 1_000, 2),
        "p95Ms": round(percentile(durations, 95) * 1_000, 2),
        "maximumMs": round(max(durations) * 1_000, 2),
    }


def submit_schedules(args: argparse.Namespace, manifest: dict) -> dict:
    participants = manifest["participants"][: args.request_count]
    body_cache = {
        (index % 20, int(item["expectedVersion"])): schedule_body(
            index % 20,
            int(item["expectedVersion"]),
        )
        for index, item in enumerate(participants)
    }

    def submit(index_and_item):
        index, item = index_and_item
        query = urlencode(
            {
                "code": args.event_code,
                "participantId": item["memberId"],
            }
        )
        url = f"{args.base_url.rstrip('/')}/events/participants/update?{query}"
        body = body_cache[(index % 20, int(item["expectedVersion"]))]
        status, payload, elapsed = request_json(
            method="PUT",
            url=url,
            access_token=item["accessToken"],
            timeout=args.timeout_seconds,
            body=body,
        )
        return {
            "index": index,
            "status": status,
            "elapsed": elapsed,
            "error": payload.get("error", "") if status < 200 or status >= 300 else "",
        }

    started = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.concurrency) as executor:
        results = list(executor.map(submit, enumerate(participants)))
    wall_seconds = time.perf_counter() - started
    durations = [result["elapsed"] for result in results]
    failures = [result for result in results if result["status"] < 200 or result["status"] >= 300]
    return {
        "requests": len(results),
        "concurrency": args.concurrency,
        "failures": failures[:20],
        "failureCount": len(failures),
        "wallSeconds": round(wall_seconds, 3),
        "throughputPerSecond": round(len(results) / wall_seconds, 2),
        "medianMs": round(statistics.median(durations) * 1_000, 2),
        "p95Ms": round(percentile(durations, 95) * 1_000, 2),
        "p99Ms": round(percentile(durations, 99) * 1_000, 2),
        "maximumMs": round(max(durations) * 1_000, 2),
    }
