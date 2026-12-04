"""FastAPI dependencies and helpers shared by API routes."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import (
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from sqlalchemy.orm import Session

from exceptions import RateLimitedError
from repositories.database import session_scope
from services import auth
from services.models import Account
from services.rate_limit import SlidingWindowLimiter

SESSION_COOKIE = "prelegal_session"


def get_session(request: Request) -> Iterator[Session]:
    """Provide a database session for one request.

    Args:
        request: Incoming request whose app state holds the engine.

    Yields:
        A session whose transaction commits after the route returns, or rolls back
        if it raises.
    """
    with session_scope(engine=request.app.state.engine) as session:
        yield session


# scope="function" commits before the response is sent, so a failed commit is
# reported to the client instead of after it has already seen a success.
DbSession = Annotated[
    Session,
    Depends(
        dependency=get_session,
        scope="function",
    ),
]


def get_current_account(request: Request) -> Account:
    """Find the signed-in user from the session cookie.

    Uses a short session of its own rather than ``DbSession``, so a route such as the
    chat does not hold a database connection while it waits for the LLM.

    Args:
        request: Incoming request, with the session cookie if the user signed in.

    Returns:
        The signed-in account.

    Raises:
        HTTPException: 401 if there is no cookie, or it is unknown or expired.
    """
    token = request.cookies.get(SESSION_COOKIE)
    account = None
    if token:
        with session_scope(engine=request.app.state.engine) as session:
            account = auth.account_for_token(
                session=session,
                token=token,
            )
    if account is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to continue.",
        )
    return account


CurrentAccount = Annotated[Account, Depends(dependency=get_current_account)]


def get_chat_limiter(request: Request) -> SlidingWindowLimiter:
    """Provide the limiter for chat messages per user.

    Args:
        request: Incoming request whose app state holds the limiter.

    Returns:
        The chat limiter.
    """
    return request.app.state.chat_limiter


def get_auth_limiter(request: Request) -> SlidingWindowLimiter:
    """Provide the limiter for failed sign-ins per email and sign-ups per address.

    Args:
        request: Incoming request whose app state holds the limiter.

    Returns:
        The auth limiter.
    """
    return request.app.state.auth_limiter


def get_address_limiter(request: Request) -> SlidingWindowLimiter:
    """Provide the limiter for sign-in attempts per client address.

    Args:
        request: Incoming request whose app state holds the limiter.

    Returns:
        The address limiter.
    """
    return request.app.state.address_limiter


ChatLimiter = Annotated[SlidingWindowLimiter, Depends(dependency=get_chat_limiter)]
AuthLimiter = Annotated[SlidingWindowLimiter, Depends(dependency=get_auth_limiter)]
AddressLimiter = Annotated[
    SlidingWindowLimiter,
    Depends(dependency=get_address_limiter),
]


def client_address(request: Request) -> str:
    """Name the client for rate limits.

    Behind Docker's published port every browser shares the gateway's address, so
    limits keyed on it apply to everyone together until a proxy forwards real ones.

    Args:
        request: Incoming request.

    Returns:
        The client's address, or "unknown".
    """
    return request.client.host if request.client else "unknown"


def too_many_requests(error: RateLimitedError) -> HTTPException:
    """Describe a refused request to the client.

    Args:
        error: The limiter's refusal.

    Returns:
        A 429 with a Retry-After header, for the route to raise.
    """
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many requests. Wait a moment and try again.",
        headers={"Retry-After": str(error.retry_after)},
    )


def set_session_cookie(
    request: Request,
    response: Response,
    token: str,
) -> None:
    """Give the browser its session cookie.

    httpOnly keeps it from page scripts; SameSite=Lax keeps other sites from sending
    it with their requests. It is Secure when the request came over HTTPS or
    ``COOKIE_SECURE`` is set, as it must be behind a proxy that ends TLS.

    Args:
        request: The request, whose scheme and app settings decide Secure.
        response: The response to set the cookie on.
        token: The session token.
    """
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=int(auth.SESSION_LIFETIME.total_seconds()),
        path="/",
        secure=request.url.scheme == "https" or request.app.state.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def clear_session_cookie(response: Response) -> None:
    """Tell the browser to forget its session cookie.

    Args:
        response: The response to clear the cookie on.
    """
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        httponly=True,
        samesite="lax",
    )
