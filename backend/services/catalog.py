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
    PartyFieldDefinition,
)

CATALOG_PATH = Path(__file__).resolve().parents[2] / "documents.json"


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
            party_definitions=catalog.party_fields,
        )
        for document in catalog.documents
    }


def _resolve(
    *,
    document: DocumentDefinition,
    fields: dict[str, FieldDefinition],
    party_definitions: list[PartyFieldDefinition],
) -> DocumentSpec:
    """Combine a document's field references with the shared field definitions.

    Args:
        document: The document as the catalog lists it.
        fields: Shared field definitions by id.
        party_definitions: The details every document asks for each party. Their ids
            (party1Name, party2Address, ...) are shared, so they carry over between
            documents.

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
            id=f"{PARTY_FIELD_PREFIX}{number}{party_field.attribute}",
            label=party_field.label,
            kind="text",
            description=party_field.description.format(
                role=f"{role} (party {number})",
            ),
            required=party_field.required,
            default="",
            role=role,
        )
        for number, role in enumerate(
            iterable=document.parties,
            start=1,
        )
        for party_field in party_definitions
    ]
    return DocumentSpec(
        id=document.id,
        name=document.name,
        description=document.description,
        parties=document.parties,
        fields=key_terms + party_fields,
    )
