"""Simple loop detector stub for consecutive identical tool calls."""

from typing import Deque
from collections import deque


class LoopDetector:
    def __init__(self, window: int = 5, threshold: int = 3):
        self.window: Deque[tuple[str, str]] = deque(maxlen=window)
        self.threshold = threshold

    def check(self, tool: str, args_hash: str) -> None:
        self.window.append((tool, args_hash))
        if len(self.window) >= self.threshold:
            last = list(self.window)[-self.threshold :]
            if all(x == last[0] for x in last):
                raise RuntimeError(f"LOOP_DETECTED: Consecutive identical call to tool '{tool}'")
