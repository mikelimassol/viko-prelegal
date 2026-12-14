"""Sign up, sign in, sign out and say who is signed in."""

from fastapi import (
    APIRouter,
    HTTPException,
    Request,
    Response,
    status,
)
from sqlalchemy.orm import Session

from api.dependencies import (
    SESSION_COOKIE,
    AddressLimiter,
    AuthLimiter,
    CurrentAccount,
    DbSession,
    clear_session_cookie,
    client_address,
    set_session_cookie,
    too_many_requests,
)
from api.schemas import (
    AccountResponse,
    SignInRequest,
    SignUpRequest,
)
from exceptions import (
    EmailTakenError,
    InvalidCredentialsError,
    RateLimitedError,
)
from services import auth
from services.models import SignedIn

router = APIRouter(prefix="/auth")


@router.post(
    path="/sign-up",
    status_code=status.HTTP_201_CREATED,
)
def sign_up(
    body: SignUpRequest,
    session: DbSession,
    limiter: AuthLimiter,
    request: Request,
    response: Response,
) -> AccountResponse:
    """Create an account and sign it in.

    Args:
        body: Name, email and password.
        session: Request-scoped database session.
        limiter: Limits sign-ups per client address.
        request: The HTTP request, for the client address and any old session.
        response: The response, which gets the session cookie.

    Returns:
        The new account.

    Raises:
        HTTPException: 409 if the email is taken, 429 after too many sign-ups from
            one address.
    """
    try:
        limiter.acquire(key=f"sign-up:{client_address(request=request)}")
    except RateLimitedError as error:
        raise too_many_requests(error=error) from error
    try:
        signed_in = auth.sign_up(
            session=session,
            name=body.name,
            email=body.email,
            password=body.password,
        )
    except EmailTakenError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Sign in instead.",
        ) from error
    return _start(
        signed_in=signed_in,
        session=session,
        request=request,
        response=response,
    )


@router.post(path="/sign-in")
def sign_in(
    body: SignInRequest,
    session: DbSession,
    limiter: AuthLimiter,
    address_limiter: AddressLimiter,
    request: Request,
    response: Response,
) -> AccountResponse:
    """Check an email and password and sign the user in.

    Each client address may try only so many times a minute, and each email may
    fail only so many times, so passwords cannot be guessed quickly. Successful
    sign-ins do not count against the email.

    Args:
        body: Email and password.
        session: Request-scoped database session.
        limiter: Limits failed sign-ins per email.
        address_limiter: Limits sign-in attempts per client address.
        request: The HTTP request, for the client address and any old session.
        response: The response, which gets the session cookie.

    Returns:
        The signed-in account.

    Raises:
        HTTPException: 401 if the email and password do not match an account, 429
            after too many attempts.
    """
    failures_key = f"sign-in-failed:{auth.normalize_email(email=body.email)}"
    try:
        address_limiter.acquire(key=f"sign-in:{client_address(request=request)}")
        limiter.check(key=failures_key)
    except RateLimitedError as error:
        raise too_many_requests(error=error) from error
    try:
        signed_in = auth.sign_in(
            session=session,
            email=body.email,
            password=body.password,
        )
    except InvalidCredentialsError as error:
        try:
            limiter.hit(key=failures_key)
        except RateLimitedError:
            pass
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="The email or password is not right.",
        ) from error
    return _start(
        signed_in=signed_in,
        session=session,
        request=request,
        response=response,
    )


@router.post(
    path="/sign-out",
    status_code=status.HTTP_204_NO_CONTENT,
)
def sign_out(
    session: DbSession,
    request: Request,
    response: Response,
) -> None:
    """End the session, if any, and clear its cookie. Safe to repeat.

    Args:
        session: Request-scoped database session.
        request: The HTTP request, with the session cookie if signed in.
        response: The response, which clears the cookie.
    """
    if token := request.cookies.get(SESSION_COOKIE):
        auth.sign_out(
            session=session,
            token=token,
        )
    clear_session_cookie(response=response)


@router.get(path="/me")
def me(account: CurrentAccount) -> AccountResponse:
    """Say who is signed in.

    Args:
        account: The signed-in user.

    Returns:
        The signed-in account.

    Raises:
        HTTPException: 401 if not signed in.
    """
    return AccountResponse.model_validate(
        obj=account,
        from_attributes=True,
    )


def _start(
    *,
    signed_in: SignedIn,
    session: Session,
    request: Request,
    response: Response,
) -> AccountResponse:
    """Replace the browser's old session, if any, with the new one.

    Args:
        signed_in: The account and its new session token.
        session: Request-scoped database session.
        request: The HTTP request, with the old session cookie if there is one.
        response: The response, which gets the new cookie.

    Returns:
        The signed-in account.
    """
    if old_token := request.cookies.get(SESSION_COOKIE):
        auth.sign_out(
            session=session,
            token=old_token,
        )
    set_session_cookie(
        request=request,
        response=response,
        token=signed_in.token,
    )
    return AccountResponse.model_validate(
        obj=signed_in.account,
        from_attributes=True,
    )
