"""The documents Prelegal can draft, read from documents.json at the repo root."""

from functools import cache
from pathlib import Path

from services.models import (
    PARTY_FIELD_PREFIX,
    Catalog,
    DocumentDefinition,
    DocumentSpec,
    FieldDefinition,
    FieldSpec,
)

CATALOG_PATH = Path(__file__).resolve().parents[2] / "documents.json"

# Every document has two parties with these fields, after its key terms. The ids
# (party1Name, party2Address, ...) are shared, so details carry over between documents.
_PARTY_FIELDS = (
    ("Name", "Print Name", "Name of the person signing for the {role}.", True),
    ("Title", "Title", "Job title of the person signing for the {role}.", False),
    ("Company", "Company", "Company name of the {role}.", False),
    (
        "Address",
        "Notice Address",
        "Email or postal address for notices to the {role}.",
        True,
    ),
)


@cache
def documents() -> dict[str, DocumentSpec]:
    """Read the document catalog at ``CATALOG_PATH`` once.

    Returns:
        Document id to document, in the file's order.

    Raises:
        OSError: If the file cannot be read.
        pydantic.ValidationError: If the file does not match the catalog schema.
    """
    catalog = Catalog.model_validate_json(
        json_data=CATALOG_PATH.read_text(encoding="utf-8")
    )
    return {
        document.id: _resolve(
            document=document,
            fields=catalog.fields,
        )
        for document in catalog.documents
    }


def _resolve(
    *,
    document: DocumentDefinition,
    fields: dict[str, FieldDefinition],
) -> DocumentSpec:
    """Combine a document's field references with the shared field definitions.

    Args:
        document: The document as the catalog lists it.
        fields: Shared field definitions by id.

    Returns:
        The document with its key terms and party fields spelled out.
    """
    key_terms = [
        FieldSpec(
            id=field_id,
            label=document.labels.get(
                field_id,
                fields[field_id].label,
            ),
            kind=fields[field_id].kind,
            description=fields[field_id].description,
            required=field_id not in document.optional,
            default=fields[field_id].default,
        )
        for field_id in document.fields
    ]
    party_fields = [
        FieldSpec(
            id=f"{PARTY_FIELD_PREFIX}{number}{attribute}",
            label=label,
            kind="text",
            description=description.format(role=f"{role} (party {number})"),
            required=required,
            default="",
            role=role,
        )
        for number, role in enumerate(
            iterable=document.parties,
            start=1,
        )
        for attribute, label, description, required in _PARTY_FIELDS
    ]
    return DocumentSpec(
        id=document.id,
        name=document.name,
        description=document.description,
        parties=document.parties,
        fields=key_terms + party_fields,
    )
