"""Fixtures shared by the backend tests."""

import pytest


@pytest.fixture
def api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    """Set a fake OpenAI key, whatever the developer's .env holds."""
    monkeypatch.setenv(
        name="OPENAI_API_KEY",
        value="test-key",
    )
