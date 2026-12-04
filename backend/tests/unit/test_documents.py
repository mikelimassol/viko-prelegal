"""The document catalog in documents.json and how it resolves."""

import json

import pytest
from pydantic import ValidationError

from services.documents import (
    CATALOG_PATH,
    documents,
)
from services.models import Catalog

REPO_ROOT = CATALOG_PATH.parent


def test_every_catalog_template_is_a_document() -> None:
    catalog = json.loads(s=(REPO_ROOT / "catalog.json").read_text(encoding="utf-8"))
    templates = {entry["filename"] for entry in catalog} - {"Mutual-NDA-coverpage.md"}
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    assert {document["template"] for document in raw["documents"]} == templates
    assert len(documents()) == 11


def test_template_files_exist() -> None:
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    for document in raw["documents"]:
        assert (REPO_ROOT / "templates" / document["template"]).is_file()


def test_documents_end_with_party_fields_for_their_roles() -> None:
    csa = documents()["csa"]
    assert csa.parties == ("Provider", "Customer")
    party_fields = [field for field in csa.fields if field.id.startswith("party")]
    assert [field.id for field in party_fields] == [
        f"party{number}{attribute}"
        for number in (1, 2)
        for attribute in ("Name", "Title", "Company", "Address")
    ]
    assert csa.fields[-len(party_fields) :] == party_fields
    assert "Customer (party 2)" in party_fields[-1].description
    assert {field.id for field in party_fields if field.required} == {
        "party1Name",
        "party1Address",
        "party2Name",
        "party2Address",
    }


def test_documents_apply_labels_optional_fields_and_defaults() -> None:
    nda = {field.id: field for field in documents()["mutual-nda"].fields}
    assert nda["jurisdiction"].label == "Jurisdiction"
    assert not nda["modifications"].required
    assert nda["governingLaw"].required
    assert nda["mndaTerm"].default == "1"
    csa = {field.id: field for field in documents()["csa"].fields}
    assert csa["jurisdiction"].label == "Chosen Courts"


@pytest.mark.parametrize(
    argnames="document",
    argvalues=[
        {"fields": ["missing"]},
        {"fields": ["effectiveDate"], "optional": ["governingLaw"]},
        {"fields": ["effectiveDate"], "labels": {"governingLaw": "Law"}},
        {"parties": ["Only one"]},
        {"fields": ["effectiveDate", "effectiveDate"]},
        {"optinal": ["effectiveDate"]},
    ],
)
def test_catalog_rejects_bad_documents(document: dict[str, object]) -> None:
    raw = {
        "partyFields": [],
        "fields": {
            "effectiveDate": {"label": "Date", "kind": "date", "description": "When"},
            "governingLaw": {"label": "Law", "kind": "text", "description": "Law"},
        },
        "documents": [
            {
                "id": "doc",
                "name": "Doc",
                "description": "A document",
                "template": "doc.md",
                "parties": ["A", "B"],
                "fields": ["effectiveDate"],
                **document,
            },
        ],
    }
    with pytest.raises(ValidationError):
        Catalog.model_validate(obj=raw)


def test_catalog_rejects_unknown_field_settings() -> None:
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    raw["fields"]["effectiveDate"]["lable"] = "Typo"
    with pytest.raises(ValidationError):
        Catalog.model_validate(obj=raw)


def test_catalog_rejects_fields_that_clash_with_party_fields() -> None:
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    raw["fields"]["party1Name"] = raw["fields"]["effectiveDate"]
    with pytest.raises(ValidationError):
        Catalog.model_validate(obj=raw)


def test_catalog_rejects_unknown_party_field_settings() -> None:
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    raw["partyFields"][0]["requried"] = True
    with pytest.raises(ValidationError):
        Catalog.model_validate(obj=raw)


def test_valid_minimal_catalog_is_accepted() -> None:
    Catalog.model_validate(
        obj={
            "partyFields": [],
            "fields": {
                "effectiveDate": {
                    "label": "Date",
                    "kind": "date",
                    "description": "When",
                },
            },
            "documents": [
                {
                    "id": "doc",
                    "name": "Doc",
                    "description": "A document",
                    "template": "doc.md",
                    "parties": ["A", "B"],
                    "fields": ["effectiveDate"],
                },
            ],
        },
    )


def test_catalog_reads_and_writes_camel_case_json() -> None:
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    catalog = Catalog.model_validate(obj=raw)
    assert catalog.party_fields[0].label == "Print Name"
    assert catalog.fields["confidentialityTerm"].open_label == "In perpetuity"
    dumped = catalog.model_dump(exclude_none=True)
    assert "partyFields" in dumped
    assert dumped["fields"]["confidentialityTerm"]["openLabel"] == "In perpetuity"


def test_catalog_rejects_duplicate_ids() -> None:
    raw = json.loads(s=CATALOG_PATH.read_text(encoding="utf-8"))
    raw["documents"].append(raw["documents"][0])
    with pytest.raises(ValidationError):
        Catalog.model_validate(obj=raw)
