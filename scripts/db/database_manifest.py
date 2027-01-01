"""Produce table counts and content hashes for the PostgreSQL restore drill."""

import hashlib
import json


def summarize_table(name, rows):
    digest = hashlib.sha256()
    count = 0
    for (value,) in rows:
        encoded = value.encode("utf-8")
        digest.update(len(encoded).to_bytes(8, "big"))
        digest.update(encoded)
        count += 1
    return {"name": name, "rows": count, "sha256": digest.hexdigest()}


def database_manifest(tables):
    entries = sorted(tables, key=lambda entry: entry["name"])
    digest = hashlib.sha256()
    for entry in entries:
        digest.update(f"{entry['name']}\0{entry['rows']}\0{entry['sha256']}\n".encode())
    return {
        "schemaVersion": 1,
        "databaseVendor": "postgresql",
        "tableCount": len(entries),
        "overallSha256": digest.hexdigest(),
        "tables": entries,
    }


def read_tables(connection):
    from psycopg import sql

    tables = connection.execute(
        """
        SELECT tablename
        FROM pg_catalog.pg_tables
        WHERE schemaname = current_schema()
        """
    ).fetchall()
    for (name,) in tables:
        # Identical records can have different physical order after pg_restore.
        # A server-side cursor also bounds memory for large availability tables.
        query = sql.SQL(
            "SELECT row_to_json(t)::text AS row_json FROM {} AS t ORDER BY row_json"
        ).format(sql.Identifier(name))
        with connection.cursor(name="manifest_rows") as cursor:
            cursor.execute(query)
            yield summarize_table(name, cursor)


def main():
    import psycopg

    # Use the same PG* connection variables as pg_dump and pg_restore.
    with psycopg.connect() as connection:
        connection.read_only = True
        connection.isolation_level = psycopg.IsolationLevel.REPEATABLE_READ
        manifest = database_manifest(read_tables(connection))
    print(json.dumps(manifest, sort_keys=True))


if __name__ == "__main__":
    main()
