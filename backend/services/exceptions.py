"""Errors raised by the services."""


class ChatError(Exception):
    """The assistant could not answer."""


class ChatUnavailableError(ChatError):
    """No OpenAI API key is configured."""


class ChatFailedError(ChatError):
    """The LLM call failed or returned an unusable answer."""
