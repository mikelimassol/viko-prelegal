"""Sign up, sign in and out, and find the user behind a session cookie."""

import hashlib
import secrets
from datetime import (
    UTC,
    datetime,
    timedelta,
)

from pwdlib import PasswordHash
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from exceptions import (
    EmailTakenError,
    InvalidCredentialsError,
)
from repositories.models import User
from repositories.session import (
    create_session,
    delete_expired_sessions,
    delete_session,
    get_user_by_token_hash,
)
from repositories.user import (
    create_user,
    get_user_by_email,
)
from services.models import (
    Account,
    SignedIn,
)

SESSION_LIFETIME = timedelta(days=30)
# The users table's unique constraint on email (see the database rule).
EMAIL_CONSTRAINT = "uq_users_email"

_password_hash = PasswordHash.recommended()
# Checked against when the email is unknown, so a wrong email takes as long to reject
# as a wrong password and response times do not reveal who has an account.
_DUMMY_HASH = _password_hash.hash(password="not the password of any account")


def normalize_email(email: str) -> str:
    """Spell an email the way it is stored, so sign-in ignores case and spaces.

    Args:
        email: The address as the user typed it.

    Returns:
        The address trimmed and in lowercase.
    """
    return email.strip().lower()


def sign_up(
    *,
    session: Session,
    name: str,
    email: str,
    password: str,
) -> SignedIn:
    """Create an account and sign it in.

    Args:
        session: Session whose transaction the new rows join.
        name: Display name.
        email: Sign-in address, in any case.
        password: The new password, already checked for length.

    Returns:
        The new account and its session token.

    Raises:
        EmailTakenError: If an account already uses this email.
    """
    email = normalize_email(email=email)
    # Checked first so a taken email does not cost an Argon2 hash; the unique
    # constraint still catches two sign-ups racing each other.
    if (
        get_user_by_email(
            session=session,
            email=email,
        )
        is not None
    ):
        raise EmailTakenError(email)
    try:
        user = create_user(
            session=session,
            email=email,
            name=name.strip(),
            password_hash=_password_hash.hash(password=password),
        )
    except IntegrityError as error:
        if not _violates(
            error=error,
            constraint=EMAIL_CONSTRAINT,
        ):
            raise
        raise EmailTakenError(email) from error
    return _start_session(
        session=session,
        user=user,
    )


def sign_in(
    *,
    session: Session,
    email: str,
    password: str,
) -> SignedIn:
    """Check an email and password and start a session.

    Args:
        session: Session whose transaction the new session joins.
        email: Sign-in address, in any case.
        password: The password to check.

    Returns:
        The account and its new session token.

    Raises:
        InvalidCredentialsError: If no account has this email and password.
    """
    user = get_user_by_email(
        session=session,
        email=normalize_email(email=email),
    )
    stored_hash = user.password_hash if user else None
    valid = _password_hash.verify(
        password=password,
        hash=stored_hash or _DUMMY_HASH,
    )
    if user is None or stored_hash is None or not valid:
        raise InvalidCredentialsError()
    delete_expired_sessions(
        session=session,
        user_id=user.id,
        now=_now(),
    )
    return _start_session(
        session=session,
        user=user,
    )


def account_for_token(
    *,
    session: Session,
    token: str,
) -> Account | None:
    """Find who a session cookie belongs to.

    Args:
        session: Session to query with.
        token: The session cookie's value.

    Returns:
        The signed-in account, or None if the token is unknown or has expired.
    """
    user = get_user_by_token_hash(
        session=session,
        token_hash=_hash_token(token=token),
        now=_now(),
    )
    return _account(user=user) if user else None


def sign_out(
    *,
    session: Session,
    token: str,
) -> None:
    """End a session, so its cookie no longer signs anyone in.

    Args:
        session: Session whose transaction the delete joins.
        token: The session cookie's value.
    """
    delete_session(
        session=session,
        token_hash=_hash_token(token=token),
    )


def _start_session(
    *,
    session: Session,
    user: User,
) -> SignedIn:
    """Create a session for a user with a new random token.

    Args:
        session: Session whose transaction the new session joins.
        user: The user signing in.

    Returns:
        The account and the token for its cookie.
    """
    token = secrets.token_urlsafe(nbytes=32)
    create_session(
        session=session,
        user_id=user.id,
        token_hash=_hash_token(token=token),
        expires_at=_now() + SESSION_LIFETIME,
    )
    return SignedIn(
        account=_account(user=user),
        token=token,
    )


def _violates(
    *,
    error: IntegrityError,
    constraint: str,
) -> bool:
    """Tell whether a database error broke a given constraint.

    Args:
        error: The error SQLAlchemy raised.
        constraint: The constraint's name.

    Returns:
        True if PostgreSQL reports that constraint as the one violated.
    """
    diag = getattr(error.orig, "diag", None)
    return diag is not None and diag.constraint_name == constraint


def _hash_token(*, token: str) -> str:
    """Hash a session token for storage and lookup.

    A fast hash is enough: the token is 256 random bits, so it cannot be guessed.

    Args:
        token: The session cookie's value.

    Returns:
        The token's SHA-256 hex digest.
    """
    return hashlib.sha256(data=token.encode()).hexdigest()


def _account(*, user: User) -> Account:
    """Describe a user for the API.

    Args:
        user: The user row.

    Returns:
        The user's id, name and email.
    """
    return Account(
        id=user.id,
        name=user.name,
        email=user.email,
    )


def _now() -> datetime:
    """Read the clock.

    Returns:
        The current time, in UTC.
    """
    return datetime.now(tz=UTC)
