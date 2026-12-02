import { FIELD_LABELS, isRequired, partyField } from "@/lib/mnda/fields";
import { PARTY_NUMBERS, type FieldId, type NdaValues } from "@/lib/mnda/types";

type Props = {
  values: NdaValues;
  errors: Partial<Record<FieldId, string>>;
  onChange: (field: FieldId, value: string) => void;
  onFocus: (field: FieldId) => void;
  onBlur: () => void;
};

const inputClass =
  "mt-1 block w-full rounded border border-field bg-white px-3 py-2 text-base text-black aria-invalid:border-error";

export function NdaForm(props: Props) {
  return (
    <div className="space-y-10" onBlur={props.onBlur}>
      <fieldset className="space-y-5">
        <Legend>Agreement</Legend>
        <Field {...props} field="purpose" hint="How confidential information may be used" multiline />
        <Field {...props} field="effectiveDate" type="date" />
        <TermField {...props} choice="mndaTerm" open="Continues until terminated" />
        <TermField {...props} choice="confidentialityTerm" open="In perpetuity" />
        <Field {...props} field="governingLaw" hint="A US state, such as Delaware" />
        <Field {...props} field="jurisdiction" hint="Such as “courts located in New Castle, DE”" />
        <Field {...props} field="modifications" hint="Changes to the standard terms, if any" multiline />
      </fieldset>

      {PARTY_NUMBERS.map((party) => (
        <fieldset key={party} className="space-y-5">
          <Legend>Party {party}</Legend>
          <Field {...props} field={partyField(party, "Name")} hint="The person signing" />
          <Field {...props} field={partyField(party, "Title")} />
          <Field {...props} field={partyField(party, "Company")} />
          <Field {...props} field={partyField(party, "Address")} hint="Email or postal address" />
        </fieldset>
      ))}
    </div>
  );
}

function Legend({ children }: { children: React.ReactNode }) {
  return <legend className="text-xl font-semibold">{children}</legend>;
}

type FieldProps = Props & { field: FieldId; hint?: string; type?: string; multiline?: boolean };

function Field({ field, hint, type = "text", multiline, values, errors, onChange, onFocus }: FieldProps) {
  const error = errors[field];
  const describedBy = [hint && `${field}-hint`, error && `${field}-error`].filter(Boolean).join(" ");
  const control = {
    id: field,
    value: values[field],
    required: isRequired(field),
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy || undefined,
    onChange: (event: { target: { value: string } }) => onChange(field, event.target.value),
    onFocus: () => onFocus(field),
    className: inputClass,
  };
  return (
    <div>
      <label htmlFor={field} className="font-medium">
        {FIELD_LABELS[field]}
        {!isRequired(field) && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {hint && <p id={`${field}-hint`} className="text-sm text-muted">{hint}</p>}
      {multiline ? <textarea {...control} rows={3} /> : <input {...control} type={type} />}
      <FieldError field={field} error={error} />
    </div>
  );
}

type TermFieldProps = Props & { choice: "mndaTerm" | "confidentialityTerm"; open: string };

function TermField({ choice, open, values, errors, onChange, onFocus }: TermFieldProps) {
  const yearsField = `${choice}Years` as const;
  const error = errors[yearsField];
  const radio = (value: "fixed" | "open") => ({
    type: "radio",
    name: choice,
    checked: values[choice] === value,
    onChange: () => onChange(choice, value),
    onFocus: () => onFocus(yearsField),
    className: "size-4 accent-desk",
  });
  return (
    <fieldset>
      <legend className="font-medium">{FIELD_LABELS[choice]}</legend>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <input {...radio("fixed")} />
          Number of years from effective date
        </label>
        <input
          id={yearsField}
          type="text"
          inputMode="numeric"
          aria-label={`${FIELD_LABELS[choice]}: ${FIELD_LABELS[yearsField].toLowerCase()}`}
          value={values[yearsField]}
          disabled={values[choice] !== "fixed"}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${yearsField}-error` : undefined}
          onChange={(event) => onChange(yearsField, event.target.value)}
          onFocus={() => onFocus(yearsField)}
          className="w-16 rounded border border-field bg-white px-2 py-1 text-base text-black disabled:opacity-50 aria-invalid:border-error"
        />
      </div>
      <FieldError field={yearsField} error={error} />
      <label className="mt-2 flex items-center gap-2">
        <input {...radio("open")} />
        {open}
      </label>
    </fieldset>
  );
}

function FieldError({ field, error }: { field: FieldId; error?: string }) {
  return error ? <p id={`${field}-error`} className="mt-1 text-sm text-error">{error}</p> : null;
}
