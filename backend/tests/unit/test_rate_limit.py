"""Sliding-window rate limiting, with a fake clock."""

import pytest

from exceptions import RateLimitedError
from services import rate_limit
from services.rate_limit import SlidingWindowLimiter
from tests.helpers import FakeClock


def _limiter(clock: FakeClock) -> SlidingWindowLimiter:
    """Allow two requests a minute per key.

    Args:
        clock: The clock the limiter reads.

    Returns:
        The limiter.
    """
    return SlidingWindowLimiter(
        limit=2,
        window=60,
        clock=clock,
    )


def test_allows_up_to_the_limit_then_refuses() -> None:
    clock = FakeClock()
    limiter = _limiter(clock=clock)
    limiter.acquire(key="a")
    clock.now += 10
    limiter.acquire(key="a")
    with pytest.raises(expected_exception=RateLimitedError) as caught:
        limiter.acquire(key="a")
    # The first request leaves the window 50 seconds from now.
    assert caught.value.retry_after == 50


def test_allows_again_once_the_oldest_request_leaves_the_window() -> None:
    clock = FakeClock()
    limiter = _limiter(clock=clock)
    limiter.acquire(key="a")
    limiter.acquire(key="a")
    clock.now += 60
    limiter.acquire(key="a")


def test_refused_requests_are_not_counted() -> None:
    clock = FakeClock()
    limiter = _limiter(clock=clock)
    limiter.acquire(key="a")
    limiter.acquire(key="a")
    for _ in range(5):
        with pytest.raises(expected_exception=RateLimitedError):
            limiter.acquire(key="a")
    clock.now += 60
    limiter.acquire(key="a")
    limiter.acquire(key="a")


def test_keys_are_limited_separately() -> None:
    limiter = _limiter(clock=FakeClock())
    limiter.acquire(key="a")
    limiter.acquire(key="a")
    limiter.acquire(key="b")


def test_check_refuses_without_counting_and_hit_counts() -> None:
    limiter = _limiter(clock=FakeClock())
    for _ in range(5):
        limiter.check(key="a")
    limiter.hit(key="a")
    limiter.hit(key="a")
    with pytest.raises(expected_exception=RateLimitedError):
        limiter.check(key="a")


def test_new_keys_wait_while_every_tracked_key_is_active(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        target=rate_limit,
        name="MAX_KEYS",
        value=2,
    )
    clock = FakeClock()
    limiter = _limiter(clock=clock)
    limiter.acquire(key="a")
    limiter.acquire(key="b")
    with pytest.raises(expected_exception=RateLimitedError) as caught:
        limiter.acquire(key="c")
    assert caught.value.retry_after == 60
    # Known keys keep working.
    limiter.acquire(key="a")


def test_idle_keys_make_room_for_new_ones(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        target=rate_limit,
        name="MAX_KEYS",
        value=2,
    )
    clock = FakeClock()
    limiter = _limiter(clock=clock)
    limiter.acquire(key="a")
    limiter.acquire(key="b")
    clock.now += 60
    limiter.acquire(key="c")
    limiter.acquire(key="d")
