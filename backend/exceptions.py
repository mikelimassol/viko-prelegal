"""Errors shared across packages, such as those a service raises and a route catches."""


class ChatError(Exception):
    """The assistant could not answer."""


class ChatUnavailableError(ChatError):
    """No OpenAI API key is configured."""


class ChatFailedError(ChatError):
    """The LLM call failed or returned an unusable answer."""


class EmailTakenError(Exception):
    """Someone has already signed up with this email."""


class InvalidCredentialsError(Exception):
    """The email and password do not match an account."""


class DocumentNotFoundError(Exception):
    """The document does not exist or belongs to another user."""


class RateLimitedError(Exception):
    """Too many requests in the current window.

    Attributes:
        retry_after: Whole seconds until the next request would be allowed.
    """

    def __init__(self, retry_after: int) -> None:
        """Say how long to wait.

        Args:
            retry_after: Whole seconds until the next request would be allowed.
        """
        super().__init__(f"Rate limited; retry after {retry_after}s")
        self.retry_after = retry_after
