import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from scripts.db.database_manifest import database_manifest, summarize_table

ROOT = Path(__file__).resolve().parents[4]


class HelperPathsTests(TestCase):
    def setUp(self):
        self.scratch = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.root = self.scratch / "checkout with spaces"
        self.bin = self.scratch / "bin"
        self.bin.mkdir()
        self.env = {"PATH": f"{self.bin}{os.pathsep}{os.defpath}"}

    @staticmethod
    def stub(path, body):
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text("#!/bin/sh\nset -eu\n" + body + "\n", encoding="utf-8")
        path.chmod(0o700)

    def copy_helper(self, name):
        target = self.root / "scripts" / name
        target.parent.mkdir(exist_ok=True, parents=True)
        shutil.copy2(ROOT / "scripts" / name, target)
        return target

    def test_docker_uses_the_web_workspace_from_an_unrelated_directory(self):
        script = self.copy_helper("deploy/docker-build-frontend.sh")
        self.stub(self.bin / "docker", 'printf "%s\\n" "$@"')
        for arguments, expected in (
            ([], ["releviz-web:local"]),
            (["local:test", "--build-arg", "A=B C"], ["local:test", "--build-arg", "A=B C"]),
        ):
            with self.subTest(arguments=arguments):
                result = subprocess.run(
                    ["bash", script, *arguments],
                    env=self.env,
                    cwd=self.scratch,
                    check=True,
                    capture_output=True,
                    text=True,
                )
                self.assertEqual(
                    result.stdout.splitlines(),
                    ["build", "-t", *expected, str(self.root / "src/web")],
                )

    def test_restore_drill_resolves_the_virtualenv_and_helpers_from_the_checkout(self):
        script = self.copy_helper("db/backup-restore-drill.sh")
        database = script.parent
        self.stub(database / "postgres-backup.sh", 'printf "sample dump" >"$1"')
        self.stub(database / "postgres-restore.sh", 'test -f "$1"')
        self.stub(self.bin / "dropdb", "exit 1")
        self.stub(self.root / "src/api/.venv/bin/python", 'exec "$TEST_PYTHON" "$@"')
        (self.root / "src/api/manage.py").write_text(
            "import os, sys\n"
            "assert sys.argv[1] in {'check', 'migrate'}\n"
            "assert os.environ['DB_NAME'] == 'restored'\n",
            encoding="utf-8",
        )
        (database / "database_manifest.py").write_text(
            "import json, os, pathlib\n"
            "with pathlib.Path(os.environ['TARGET_LOG']).open('a') as output:\n"
            "    print(os.environ['PGDATABASE'], file=output)\n"
            "print(json.dumps(dict(tableCount=2, overallSha256='sample')))\n",
            encoding="utf-8",
        )
        log = self.scratch / "targets"
        artifacts = self.scratch / "backup evidence"
        subprocess.run(
            ["bash", script],
            cwd=self.scratch,
            check=True,
            capture_output=True,
            env={
                **self.env,
                "TEST_PYTHON": sys.executable,
                "TARGET_LOG": str(log),
                "DRILL_ARTIFACT_DIR": str(artifacts),
                "PGDATABASE": "original",
                "RESTORE_DATABASE": "restored",
                "KEEP_RESTORE_DATABASE": "1",
            },
        )
        self.assertEqual(log.read_text().splitlines(), ["original", "restored"])
        evidence = json.loads((artifacts / "evidence.json").read_text())
        self.assertEqual(evidence["status"], "passed")
        self.assertEqual(evidence["tableCount"], 2)


class DatabaseManifestTests(TestCase):
    def test_ordered_private_summary_includes_empty_tables(self):
        empty = summarize_table("empty", [])
        populated = summarize_table("contacts", [('{"email":"example@test.invalid"}',)])
        result = database_manifest([empty, populated])
        self.assertEqual(result, database_manifest([populated, empty]))
        self.assertEqual(result["tables"], [populated, empty])
        self.assertEqual([row["rows"] for row in result["tables"]], [1, 0])
        self.assertNotIn("example@test.invalid", json.dumps(result))

    def test_row_boundaries_and_table_names_are_part_of_the_digest(self):
        def digest(table, *values):
            return database_manifest([summarize_table(table, [(v,) for v in values])])[
                "overallSha256"
            ]

        original = digest("samples", "1", "23")
        self.assertNotEqual(original, digest("samples", "12", "3"))
        self.assertNotEqual(original, digest("others", "1", "23"))
