from __future__ import annotations

import contextlib
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

from mneme.config import SERVER_HOST, SERVER_PORT

SERVER_URL = f"http://{SERVER_HOST}:{SERVER_PORT}"


def is_running(timeout: float = 0.3) -> bool:
    with contextlib.suppress(OSError):
        with socket.create_connection((SERVER_HOST, SERVER_PORT), timeout=timeout):
            return True
    return False


def ensure_server(project_root: Path | None = None) -> str:
    if is_running():
        return SERVER_URL
    with contextlib.suppress(Exception):
        env = {**os.environ, "MNEME_PROJECT_ROOT": str(project_root or Path.cwd())}
        subprocess.Popen(
            [sys.executable, "-m", "mneme.server"],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        for _ in range(20):
            if is_running():
                break
            time.sleep(0.25)
    return SERVER_URL
