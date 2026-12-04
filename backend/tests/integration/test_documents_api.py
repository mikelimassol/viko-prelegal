"""Save and reopen drafts against PostgreSQL, through the HTTP API."""

from fastapi.testclient import TestClient
from sqlalchemy import (
    Engine,
    delete,
    func,
    select,
    update,
)

from repositories.database import session_scope
from repositories.models import (
    Document,
    User,
    UserSession,
)
from tests.helpers import (
    NDA,
    create_draft,
    sign_up,
)

MESSAGES = [
    {"role": "assistant", "content": "Which document do you need?"},
    {"role": "user", "content": "An NDA please"},
    {"role": "assistant", "content": "Who are the parties?", "filled": ["Purpose"]},
    {"role": "assistant", "content": "I still need the parties.", "reminder": True},
]


def test_new_draft_is_empty(client: TestClient) -> None:
    sign_up(client=client)
    created = create_draft(client=client)
    assert created["documentType"] == NDA
    assert created["answers"] == {}
    assert created["messages"] == []
    assert created["createdOn"] == "2026-12-04"


def test_saved_answers_and_chat_reopen_as_saved(client: TestClient) -> None:
    sign_up(client=client)
    created = create_draft(client=client)
    answers = {"purpose": "Exploring a deal", "party1Company": "Acme Inc."}
    response = client.patch(
        url=f"/api/documents/{created['id']}",
        json={"answers": answers, "messages": MESSAGES},
    )
    assert response.status_code == 200
    reopened = client.get(url=f"/api/documents/{created['id']}").json()
    assert reopened["answers"] == answers
    assert reopened["messages"] == MESSAGES
    assert reopened["updatedAt"] > created["updatedAt"]


def test_partial_save_keeps_what_it_leaves_out(client: TestClient) -> None:
    sign_up(client=client)
    created = create_draft(client=client)
    client.patch(
        url=f"/api/documents/{created['id']}",
        json={"answers": {"purpose": "A deal"}, "messages": MESSAGES},
    )
    client.patch(
        url=f"/api/documents/{created['id']}",
        json={"documentType": "csa"},
    )
    reopened = client.get(url=f"/api/documents/{created['id']}").json()
    assert reopened["documentType"] == "csa"
    assert reopened["answers"] == {"purpose": "A deal"}
    assert reopened["messages"] == MESSAGES


def test_list_shows_titles_and_progress_newest_first(client: TestClient) -> None:
    sign_up(client=client)
    first = create_draft(client=client)
    second = create_draft(
        client=client,
        document_type="csa",
    )
    client.patch(
        url=f"/api/documents/{first['id']}",
        json={"answers": {"party1Company": "Acme Inc.", "party2Name": "Grace"}},
    )
    listed = client.get(url="/api/documents").json()
    assert [item["id"] for item in listed] == [first["id"], second["id"]]
    assert listed[0]["title"] == "Mutual Non-Disclosure Agreement: Acme Inc. and Grace"
    assert listed[0]["documentType"] == NDA
    assert 0 < listed[0]["filled"] < listed[0]["required"]


def test_list_leaves_out_drafts_of_documents_no_longer_offered(
    client: TestClient,
    engine: Engine,
) -> None:
    sign_up(client=client)
    stale = create_draft(client=client)
    kept = create_draft(client=client)
    with session_scope(engine=engine) as session:
        session.execute(
            statement=update(Document)
            .where(Document.id == stale["id"])
            .values(document_type="retired-document")
        )
    response = client.get(url="/api/documents")
    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [kept["id"]]


def test_users_only_see_their_own_documents(client: TestClient) -> None:
    sign_up(client=client)
    created = create_draft(client=client)
    client.post(url="/api/auth/sign-out")
    sign_up(
        client=client,
        email="grace@example.com",
    )
    assert client.get(url="/api/documents").json() == []
    path = f"/api/documents/{created['id']}"
    assert client.get(url=path).status_code == 404
    assert (
        client.patch(
            url=path,
            json={"answers": {}},
        ).status_code
        == 404
    )
    assert client.delete(url=path).status_code == 404


def test_deleted_document_is_gone(client: TestClient) -> None:
    sign_up(client=client)
    created = create_draft(client=client)
    path = f"/api/documents/{created['id']}"
    assert client.delete(url=path).status_code == 204
    assert client.get(url=path).status_code == 404
    assert client.get(url="/api/documents").json() == []


def test_deleting_a_user_deletes_their_sessions_and_documents(
    client: TestClient,
    engine: Engine,
) -> None:
    sign_up(client=client)
    create_draft(client=client)
    with session_scope(engine=engine) as session:
        session.execute(statement=delete(table=User))
    with session_scope(engine=engine) as session:
        for model in (UserSession, Document):
            count = session.scalar(
                statement=select(func.count()).select_from(model),
            )
            assert count == 0
