"""Optional record of each session, for testing. Off unless RUN_LOG=1. Text and timings only, never audio."""
import json
import logging
import time
from pathlib import Path

from . import config

log = logging.getLogger("margaret.runlog")
FOLDER = Path(__file__).parent.parent / "runs"


def write(session, event: str, **data):
    """Add one line to this session's file. A failed write must never interrupt the conversation."""
    if not config.RUN_LOG:
        return
    name = time.strftime("%Y%m%d-%H%M%S", time.localtime(session.started)) + f"-{session.id[:6]}.jsonl"
    row = {"at": round(time.time() - session.started, 1), "event": event, **data}
    try:
        FOLDER.mkdir(exist_ok=True)
        with open(FOLDER / name, "a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    except OSError as e:
        log.warning("Run log failed: %s", type(e).__name__)
