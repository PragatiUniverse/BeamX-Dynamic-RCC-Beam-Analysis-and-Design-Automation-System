import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone

DB_PATH = os.path.join(os.path.dirname(__file__), "beamx_python.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS beam_designs (
                id TEXT PRIMARY KEY,
                project_name TEXT NOT NULL,
                beam_label TEXT NOT NULL,
                status TEXT NOT NULL,
                input_json TEXT NOT NULL,
                output_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )


def save_design(input_data: dict, output_data: dict) -> dict:
    init_db()
    design_id = input_data.get("id") or str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO beam_designs (id, project_name, beam_label, status, input_json, output_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, COALESCE((SELECT created_at FROM beam_designs WHERE id = ?), ?), ?)
            """,
            (
                design_id,
                input_data.get("projectName", "Untitled Project"),
                input_data.get("beamLabel", "B1"),
                output_data.get("status", "NOT VERIFIED"),
                json.dumps(input_data),
                json.dumps(output_data),
                design_id,
                now,
                now,
            ),
        )
    return {"id": design_id, "status": output_data.get("status")}


def list_designs() -> list[dict]:
    init_db()
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM beam_designs ORDER BY updated_at DESC").fetchall()
        return [
            {
                "id": r["id"],
                "projectName": r["project_name"],
                "beamLabel": r["beam_label"],
                "status": r["status"],
                "input": json.loads(r["input_json"]),
                "output": json.loads(r["output_json"]),
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in rows
        ]
