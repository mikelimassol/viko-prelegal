"""Check the metadata Alembic diffs against."""

from repositories.models import Base


def test_users_constraints_follow_the_naming_convention() -> None:
    names = {
        constraint.name for constraint in Base.metadata.tables["users"].constraints
    }
    assert names == {
        "pk_users",
        "uq_users_email",
    }
