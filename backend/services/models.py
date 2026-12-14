"""Service models: document definitions, chat turns and results, accounts and drafts."""

from datetime import (
    date,
    datetime,
)
from typing import (
    Annotated,
    Any,
    Literal,
    Self,
    TypedDict,
)

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    create_model,
    model_validator,
)
from pydantic.alias_generators import to_camel

MAX_FIELD_LENGTH = 2000

FieldValue = Annotated[str, Field(max_length=MAX_FIELD_LENGTH)]

# "term" holds a whole number of years from 1 to 99, or "open" for no fixed end.
FieldKind = Literal["text", "multiline", "date", "term"]

# Party fields (party1Name, party2Address, ...) are generated for every document.
PARTY_FIELD_PREFIX = "party"

# A field default that stands for the user's local date.
DEFAULT_TODAY = "today"


class CamelModel(BaseModel):
    """A model whose JSON uses camelCase names for its snake_case attributes.

    APIs and documents.json use camelCase; subclasses accept either spelling and
    always write camelCase.
    """

    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
    )


class PartyFieldDefinition(CamelModel):
    """A detail every document asks for each party, such as the signer's name."""

    model_config = ConfigDict(extra="forbid")

    attribute: str
    label: str
    # Says whose detail it is through "{role}", for example "the Customer (party 2)".
    description: str
    required: bool
    hint: str | None = None


class FieldDefinition(CamelModel):
    """A field as documents.json defines it, shared by every document that uses it."""

    model_config = ConfigDict(extra="forbid")

    label: str
    kind: FieldKind
    description: str
    default: str = ""
    # Display settings that only the frontend reads.
    hint: str | None = None
    open_label: str | None = None
    empty: str | None = None


class DocumentDefinition(CamelModel):
    """A document as documents.json lists it, referring to shared fields by id."""

    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    template: str
    parties: tuple[str, str]
    fields: list[str]
    optional: list[str] = []
    labels: dict[str, str] = {}


class Catalog(CamelModel):
    """The whole of documents.json."""

    model_config = ConfigDict(extra="forbid")

    party_fields: list[PartyFieldDefinition]
    fields: dict[str, FieldDefinition]
    documents: list[DocumentDefinition]

    @model_validator(mode="after")
    def _references_are_known(self) -> Self:
        """Reject mistakes that would otherwise change documents silently.

        Returns:
            The catalog unchanged.

        Raises:
            ValueError: If two documents share an id, a shared field id would clash
                with the generated party fields, or a document uses a field twice, uses
                an undefined field, or makes optional or relabels a field it does not
                use.
        """
        ids = [document.id for document in self.documents]
        if len(set(ids)) != len(ids):
            raise ValueError("Document ids must be unique")
        if clashing := [
            field_id
            for field_id in self.fields
            if field_id.startswith(PARTY_FIELD_PREFIX)
        ]:
            raise ValueError(f"Field ids clash with party fields: {clashing}")
        for document in self.documents:
            if len(set(document.fields)) != len(document.fields):
                raise ValueError(f"{document.id}: a field is listed twice")
            unknown = set(document.fields) - set(self.fields)
            stray = (set(document.optional) | set(document.labels)) - set(
                document.fields
            )
            if unknown or stray:
                raise ValueError(
                    f"{document.id}: unknown fields {sorted(unknown | stray)}"
                )
        return self


class FieldSpec(BaseModel):
    """One field of one document, with that document's label and requirement."""

    id: str
    label: str
    kind: FieldKind
    description: str
    required: bool
    default: str
    # The party a party field belongs to, such as "Provider"; None for key terms.
    role: str | None = None


class DocumentSpec(BaseModel):
    """A document ready for the chat: its key terms followed by its party fields."""

    id: str
    name: str
    description: str
    parties: tuple[str, str]
    fields: list[FieldSpec]


class ChatTurn(BaseModel):
    """The model's structured answer to one user message, before a document is chosen.

    No field has a default, so every property is required, as strict Structured
    Outputs demand.
    """

    reply: str = Field(description="Your message to the user, in plain text.")
    document: str | None = Field(
        description=(
            "Id of the document to draft from now on, set only in the turn where the "
            "user chooses or confirms a different document. Otherwise null."
        ),
    )


class ChatTurnWithUpdates(ChatTurn):
    """A turn about a chosen document. ``chat_turn_model`` narrows ``updates``."""

    asking: str | None = Field(
        description=(
            "Id of the one field your reply asks the user about, or null if it asks "
            "about none."
        ),
    )
    updates: BaseModel


_turn_models: dict[str, type[ChatTurnWithUpdates]] = {}


def chat_turn_model(
    *,
    document: DocumentSpec | None,
) -> type[ChatTurn]:
    """Build (once per document) the Structured Outputs schema for a chat turn.

    Args:
        document: The document being drafted, or None while the user is choosing.

    Returns:
        ``ChatTurn`` without a document, otherwise a ``ChatTurnWithUpdates`` subclass
        whose ``updates`` has one nullable, required property per field.
    """
    if document is None:
        return ChatTurn
    if document.id not in _turn_models:
        fields: dict[str, Any] = {
            field.id: (
                str | None,
                Field(description=_describe(field=field)),
            )
            for field in document.fields
        }
        updates = create_model(
            "Updates",
            **fields,
        )
        _turn_models[document.id] = create_model(
            "ChatTurnWithUpdates",
            __base__=ChatTurnWithUpdates,
            updates=(
                updates,
                Field(description="Field changes in this turn. Null leaves a field."),
            ),
        )
    return _turn_models[document.id]


def _describe(*, field: FieldSpec) -> str:
    """Describe a field to the model, adding the format that ``sanitize`` accepts.

    Args:
        field: The field, whose kind decides the required format.

    Returns:
        The field's description followed by its format, if it has one.
    """
    if field.kind == "date":
        return f"{field.description} Write it as YYYY-MM-DD."
    if field.kind == "term":
        return (
            f"{field.description} Write a whole number of years from 1 to 99 as "
            "digits, or 'open' for no fixed end."
        )
    return field.description


class Message(TypedDict):
    """One message of the conversation, in the shape the LLM API takes."""

    role: Literal["system", "user", "assistant"]
    content: str


class ChatResult(BaseModel):
    """What the user sees after one turn: the reply, a document choice and changes."""

    reply: str
    document: str | None
    updates: dict[str, str]
    asking: str | None = Field(
        description="The field the reply asks about, so the app can point to it.",
    )


class Account(BaseModel):
    """A signed-in user, as services hand them to the API.

    Attributes:
        id: The user's id.
        name: Display name.
        email: Sign-in address, in lowercase.
    """

    model_config = ConfigDict(frozen=True)

    id: int
    name: str
    email: str


class SignedIn(BaseModel):
    """The result of signing up or in: the account and its new session token.

    Attributes:
        account: The signed-in user.
        token: The session token for the cookie. Only its hash is stored.
    """

    account: Account
    token: str


class DocumentOverview(BaseModel):
    """A saved draft as the document list shows it.

    Attributes:
        id: The draft's id.
        document_type: Id of the document in documents.json.
        title: The document's name, followed by the parties' names once known.
        filled: How many required fields have a value.
        required: How many required fields the document has.
        updated_at: When the draft last changed.
    """

    id: int
    document_type: str
    title: str
    filled: int
    required: int
    updated_at: datetime


class Draft(BaseModel):
    """A saved draft with everything needed to reopen it.

    Attributes:
        id: The draft's id.
        document_type: Id of the document in documents.json.
        answers: Every value the user has given, by field id, for any document.
        messages: The chat as the app shows it.
        created_on: The user's local date when the draft started.
        updated_at: When the draft last changed.
    """

    id: int
    document_type: str
    answers: dict[str, str]
    messages: list[dict[str, Any]]
    created_on: date
    updated_at: datetime
