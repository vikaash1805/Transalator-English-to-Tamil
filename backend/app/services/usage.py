"""In-memory daily usage statistics tracker for API telemetry."""

from dataclasses import dataclass
from datetime import datetime, timezone
from threading import Lock


@dataclass(frozen=True)
class UsageSnapshot:
    """Point-in-time daily usage counters and completion percentage."""

    date: str
    daily_requests: int
    daily_request_limit: int
    daily_chars: int
    daily_char_limit: int
    tts_requests: int
    tts_chars: int
    cache_hits: int
    usage_percent: float


class UsageTracker:
    """Thread-safe daily usage counter that resets automatically on UTC date change."""

    def __init__(self, *, daily_request_limit: int = 10000, daily_char_limit: int = 5000000) -> None:
        self._lock = Lock()
        self._daily_request_limit = max(1, daily_request_limit)
        self._daily_char_limit = max(1, daily_char_limit)
        self._date = self._today()
        self._daily_requests = 0
        self._daily_chars = 0
        self._tts_requests = 0
        self._tts_chars = 0
        self._cache_hits = 0

    @staticmethod
    def _today() -> str:
        return datetime.now(timezone.utc).date().isoformat()

    def _roll_if_needed(self) -> None:
        today = self._today()
        if today != self._date:
            self._date = today
            self._daily_requests = 0
            self._daily_chars = 0
            self._tts_requests = 0
            self._tts_chars = 0
            self._cache_hits = 0

    def record_translation(self, char_count: int, *, cache_hit: bool = False) -> UsageSnapshot:
        """Increment daily translation request and character totals."""
        with self._lock:
            self._roll_if_needed()
            self._daily_requests += 1
            self._daily_chars += max(0, char_count)
            if cache_hit:
                self._cache_hits += 1
            return self._build_snapshot()

    def record_tts(self, char_count: int) -> UsageSnapshot:
        """Increment daily speech synthesis request and character totals."""
        with self._lock:
            self._roll_if_needed()
            self._tts_requests += 1
            self._tts_chars += max(0, char_count)
            return self._build_snapshot()

    def snapshot(self) -> UsageSnapshot:
        """Return current daily usage snapshot without incrementing counters."""
        with self._lock:
            self._roll_if_needed()
            return self._build_snapshot()

    def _build_snapshot(self) -> UsageSnapshot:
        req_pct = (self._daily_requests / self._daily_request_limit) * 100.0
        char_pct = (self._daily_chars / self._daily_char_limit) * 100.0
        usage_pct = round(min(100.0, max(req_pct, char_pct)), 2)
        return UsageSnapshot(
            date=self._date,
            daily_requests=self._daily_requests,
            daily_request_limit=self._daily_request_limit,
            daily_chars=self._daily_chars,
            daily_char_limit=self._daily_char_limit,
            tts_requests=self._tts_requests,
            tts_chars=self._tts_chars,
            cache_hits=self._cache_hits,
            usage_percent=usage_pct,
        )
