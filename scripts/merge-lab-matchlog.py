#!/usr/bin/env python3
"""Merge a CDP extract {playerId, rows} into convex/lab/data/matchLogs.json"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "convex/lab/data/matchLogs.json"


def main():
    raw = sys.stdin.read().strip()
    if not raw:
        # optional: path arg to cdp response file
        if len(sys.argv) < 2:
            raise SystemExit("need stdin json or file path")
        raw = Path(sys.argv[1]).read_text()
        payload = json.loads(raw)
        # unwrap CDP envelope if present
        if isinstance(payload, dict) and "result" in payload:
            val = payload["result"]
            if isinstance(val, dict) and "value" in val:
                payload = val["value"]
            elif isinstance(val, dict) and "result" in val and "value" in val["result"]:
                payload = val["result"]["value"]
    else:
        payload = json.loads(raw)

    player_id = payload["playerId"]
    rows = payload["rows"]
    doc = json.loads(OUT.read_text()) if OUT.exists() else {
        "source": "fbref",
        "season": "2025-2026",
        "competition": "Premier League",
        "players": {},
    }
    doc["players"][player_id] = {
        "fbrefId": payload.get("fbrefId"),
        "matches": rows,
        "matchCount": len(rows),
        "minutes": sum(r["minutes"] for r in rows),
    }
    OUT.write_text(json.dumps(doc, indent=2) + "\n")
    print(f"merged {player_id}: {len(rows)} PL matches, {doc['players'][player_id]['minutes']} min")


if __name__ == "__main__":
    main()
