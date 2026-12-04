"""Data models for the Mutual NDA chat: field values, LLM output and results."""

from typing import (
    Annotated,
    Literal,
    TypedDict,
)

from pydantic import (
    BaseModel,
    Field,
)

MAX_FIELD_LENGTH = 2000

FieldValue = Annotated[str, Field(max_length=MAX_FIELD_LENGTH)]


class NdaFields(BaseModel):
    """Current NDA field values as the frontend holds them; empty is not provided."""

    purpose: FieldValue
    effectiveDate: FieldValue
    mndaTerm: FieldValue
    mndaTermYears: FieldValue
    confidentialityTerm: FieldValue
    confidentialityTermYears: FieldValue
    governingLaw: FieldValue
    jurisdiction: FieldValue
    modifications: FieldValue
    party1Name: FieldValue
    party1Title: FieldValue
    party1Company: FieldValue
    party1Address: FieldValue
    party2Name: FieldValue
    party2Title: FieldValue
    party2Company: FieldValue
    party2Address: FieldValue


class NdaUpdates(BaseModel):
    """Field changes the model makes in one turn. Null leaves a field unchanged.

    No field has a default, so every property is required, as strict Structured
    Outputs demand.
    """

    purpose: str | None = Field(
        description=(
            "How the parties may use Confidential Information, written as a full "
            "phrase like the default: 'Evaluating whether to enter into a business "
            "relationship with the other party.'"
        ),
    )
    effectiveDate: str | None = Field(
        description="Date the NDA takes effect, as YYYY-MM-DD.",
    )
    mndaTerm: Literal["fixed", "open"] | None = Field(
        description=(
            "'fixed': the NDA expires mndaTermYears after the effective date. "
            "'open': it continues until either party terminates it."
        ),
    )
    mndaTermYears: str | None = Field(
        description=(
            "Whole number of years from 1 to 99, as digits, when mndaTerm is 'fixed'."
        ),
    )
    confidentialityTerm: Literal["fixed", "open"] | None = Field(
        description=(
            "'fixed': confidentiality lasts confidentialityTermYears from the "
            "effective date. 'open': it lasts in perpetuity."
        ),
    )
    confidentialityTermYears: str | None = Field(
        description=(
            "Whole number of years from 1 to 99, as digits, when confidentialityTerm "
            "is 'fixed'."
        ),
    )
    governingLaw: str | None = Field(
        description="US state whose laws govern the NDA, for example 'Delaware'.",
    )
    jurisdiction: str | None = Field(
        description=(
            "Courts for disputes, for example 'courts located in New Castle, DE'."
        ),
    )
    modifications: str | None = Field(
        description="Changes to the Common Paper standard terms, if any.",
    )
    party1Name: str | None = Field(
        description="Name of the person signing for party 1."
    )
    party1Title: str | None = Field(description="Job title of party 1's signer.")
    party1Company: str | None = Field(description="Company of party 1.")
    party1Address: str | None = Field(
        description="Email or postal address for notices to party 1.",
    )
    party2Name: str | None = Field(
        description="Name of the person signing for party 2."
    )
    party2Title: str | None = Field(description="Job title of party 2's signer.")
    party2Company: str | None = Field(description="Company of party 2.")
    party2Address: str | None = Field(
        description="Email or postal address for notices to party 2.",
    )


class ChatTurn(BaseModel):
    """The model's structured answer to one user message."""

    reply: str = Field(description="Your message to the user, in plain text.")
    updates: NdaUpdates


class Message(TypedDict):
    """One message of the conversation, in the shape the LLM API takes."""

    role: Literal["system", "user", "assistant"]
    content: str


class ChatResult(BaseModel):
    """What the user sees after one turn: the reply and the fields it changed."""

    reply: str
    updates: dict[str, str]
