"""Limit how often one key (a user, an email or an address) may make a request."""

import math
import time
from collections import deque
from collections.abc import Callable
from threading import Lock

from exceptions import RateLimitedError

# Keys such as emails come from anyone, so the limiter tracks at most this many. Idle
# keys are swept out at most once per window; while it is still full, new keys wait.
MAX_KEYS = 10_000


class SlidingWindowLimiter:
    """Allow at most ``limit`` counted requests per key in any ``window`` seconds.

    State lives in this process only, which suits Prelegal's single app container.
    Routes run in worker threads, so a lock guards it.
    """

    def __init__(
        self,
        *,
        limit: int,
        window: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        """Set the limit.

        Args:
            limit: Requests allowed per key in one window.
            window: Length of the window in seconds.
            clock: Returns the current time in seconds; tests pass a fake.
        """
        self._limit = limit
        self._window = window
        self._clock = clock
        self._requests: dict[str, deque[float]] = {}
        self._last_sweep = -math.inf
        self._lock = Lock()

    def check(self, key: str) -> None:
        """Refuse a key that is over the limit, without counting this request.

        Args:
            key: Who is making the request, such as "sign-in:ada@example.com".

        Raises:
            RateLimitedError: If the key already made ``limit`` counted requests in
                the window.
        """
        with self._lock:
            self._refuse_if_full(
                key=key,
                now=self._clock(),
            )

    def hit(self, key: str) -> None:
        """Count a request for a key.

        Args:
            key: Who made the request.

        Raises:
            RateLimitedError: If the limiter is tracking ``MAX_KEYS`` active keys and
                this key is new.
        """
        now = self._clock()
        with self._lock:
            self._recent(
                key=key,
                now=now,
            ).append(now)

    def acquire(self, key: str) -> None:
        """Count a request for a key, or refuse it if the key is over the limit.

        Args:
            key: Who is making the request, such as "chat:12".

        Raises:
            RateLimitedError: If the key is over the limit; refused requests are not
                counted.
        """
        now = self._clock()
        with self._lock:
            self._refuse_if_full(
                key=key,
                now=now,
            )
            self._recent(
                key=key,
                now=now,
            ).append(now)

    def _refuse_if_full(
        self,
        *,
        key: str,
        now: float,
    ) -> None:
        """Raise if a key has no requests left in the window. Call with the lock held.

        Args:
            key: The key to check.
            now: The current time in seconds.

        Raises:
            RateLimitedError: If the key is over the limit.
        """
        requests = self._recent(
            key=key,
            now=now,
        )
        if len(requests) >= self._limit:
            raise RateLimitedError(
                retry_after=self._seconds_until(
                    when=requests[0] + self._window,
                    now=now,
                )
            )

    def _recent(
        self,
        *,
        key: str,
        now: float,
    ) -> deque[float]:
        """A key's requests in the current window. Call with the lock held.

        Args:
            key: The key.
            now: The current time in seconds.

        Returns:
            The key's request times, oldest first, with expired ones dropped.

        Raises:
            RateLimitedError: If the key is new and the limiter is full.
        """
        if key not in self._requests:
            if len(self._requests) >= MAX_KEYS:
                self._sweep(now=now)
            if len(self._requests) >= MAX_KEYS:
                raise RateLimitedError(
                    retry_after=self._seconds_until(
                        when=self._last_sweep + self._window,
                        now=now,
                    )
                )
            self._requests[key] = deque()
        requests = self._requests[key]
        while requests and requests[0] <= now - self._window:
            requests.popleft()
        return requests

    def _sweep(self, *, now: float) -> None:
        """Drop keys idle for a whole window, at most once per window.

        Args:
            now: The current time in seconds.
        """
        if now - self._last_sweep < self._window:
            return
        self._last_sweep = now
        self._requests = {
            key: requests
            for key, requests in self._requests.items()
            if requests and requests[-1] > now - self._window
        }

    @staticmethod
    def _seconds_until(
        *,
        when: float,
        now: float,
    ) -> int:
        """Whole seconds from now until a time, at least one.

        Args:
            when: The time to wait for.
            now: The current time.

        Returns:
            The wait, rounded up.
        """
        return max(
            1,
            math.ceil(when - now),
        )
