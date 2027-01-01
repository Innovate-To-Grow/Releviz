#!/usr/bin/env python3
"""Prepare a disposable local PostgreSQL fixture for the HTTP scale runner.

This command writes application rows and a short-lived bearer-token manifest.
It refuses non-PostgreSQL, non-performance-named, or remote databases unless
the operator deliberately opts out of each guard.  It never drops a database.
"""

from __future__ import annotations

import argparse
import json
import stat
import sys
from pathlib import Path

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from scripts.perf.database_fixture import create_event, create_roster
from scripts.perf.runtime import REPOSITORY_ROOT, assert_safe_database, configure_django
from scripts.perf.scale_data import PARTICIPANT_TOTAL, SLOT_TOTAL


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Create a disposable 1,000-person/1,000-slot PostgreSQL HTTP fixture."
    )
    parser.add_argument(
        "--settings",
        default="config.settings.test_postgres",
        help="Django settings module (default: config.settings.test_postgres).",
    )
    parser.add_argument("--event-code", default="PERF1000")
    parser.add_argument(
        "--confirm-code",
        required=True,
        help="Must exactly match --event-code to authorize database writes.",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path("/tmp/releviz-perf1000-manifest.json"),
        help="Secret output manifest (default: /tmp/releviz-perf1000-manifest.json).",
    )
    parser.add_argument(
        "--replace",
        action="store_true",
        help="Delete and recreate only an existing event with this exact code.",
    )
    parser.add_argument(
        "--allow-remote-database",
        action="store_true",
        help="Override the loopback database-host guard.",
    )
    parser.add_argument(
        "--allow-nonperformance-database-name",
        action="store_true",
        help="Override the requirement that the database name contain 'test' or 'perf'.",
    )
    parser.add_argument(
        "--allow-workspace-manifest",
        action="store_true",
        help="Allow the short-lived bearer-token manifest to be written inside the repository.",
    )
    args = parser.parse_args()
    args.event_code = args.event_code.strip().upper()
    if not args.event_code or len(args.event_code) > 16:
        parser.error("--event-code must contain 1-16 characters")
    if args.confirm_code.strip().upper() != args.event_code:
        parser.error("--confirm-code must exactly match --event-code")
    try:
        args.manifest.resolve().relative_to(REPOSITORY_ROOT)
    except ValueError:
        pass
    else:
        if not args.allow_workspace_manifest:
            parser.error(
                "refusing to write bearer tokens inside the repository; choose /tmp or pass "
                "--allow-workspace-manifest"
            )
    return args


def access_token_for(member) -> str:
    from apps.authn.services.security import issue_session_refresh_token

    return str(issue_session_refresh_token(member).access_token)


def create_fixture(args: argparse.Namespace) -> dict:
    from django.db import transaction

    with transaction.atomic():
        event, organizer = create_event(args)
        members, participants = create_roster(event)
        manifest = {
            "eventCode": event.code,
            "slotCount": SLOT_TOTAL,
            "participantCount": PARTICIPANT_TOTAL,
            "accessTokenLifetimeNote": (
                "Tokens use the configured short access lifetime; run the HTTP scenario "
                "immediately after preparing this file."
            ),
            "organizer": {
                "memberId": str(organizer.pk),
                "accessToken": access_token_for(organizer),
            },
            "participants": [
                {
                    "memberId": str(member.pk),
                    "participantId": str(participant.pk),
                    "expectedVersion": participant.version,
                    "accessToken": access_token_for(member),
                }
                for member, participant in zip(members, participants, strict=True)
            ],
        }
    return manifest


def main() -> int:
    args = parse_args()
    configure_django(args.settings)
    database = assert_safe_database(args)
    manifest = create_fixture(args)
    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    args.manifest.write_text(json.dumps(manifest, separators=(",", ":")), encoding="utf-8")
    args.manifest.chmod(stat.S_IRUSR | stat.S_IWUSR)
    print(
        f"Created event {manifest['eventCode']} with {manifest['participantCount']} participants "
        f"and {manifest['slotCount']} slots in PostgreSQL {database['name']!r} "
        f"on {database['host']}."
    )
    print(f"Wrote short-lived bearer-token manifest to {args.manifest} (mode 0600).")
    print("Run the HTTP scenario now, then delete the manifest.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
