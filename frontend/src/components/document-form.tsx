import type { DocumentSpec, FieldSpec, Values } from "@/lib/documents/types";

type Props = {
  spec: DocumentSpec;
  values: Values;
  errors: Record<string, string>;
  onChange: (field: string, value: string) => void;
  onFocus: (field: string) => void;
  onBlur: () => void;
};

const inputClass =
  "mt-1 block w-full rounded border border-field bg-white px-3 py-2 text-base text-black aria-invalid:border-error";

export function DocumentForm(props: Props) {
  const { spec } = props;
  const groups = [
    { legend: "Key terms", fields: spec.fields.filter((field) => !field.party) },
    ...spec.parties.map((party, index) => ({
      legend: party,
      fields: spec.fields.filter((field) => field.party?.number === index + 1),
    })),
  ];
  return (
    <div className="space-y-10" onBlur={props.onBlur}>
      {groups.map((group) => (
        <fieldset key={group.legend} className="space-y-5">
          <legend className="text-xl font-semibold">{group.legend}</legend>
          {group.fields.map((field) =>
            field.kind === "term" ? (
              <TermField key={field.id} {...props} field={field} />
            ) : (
              <Field key={field.id} {...props} field={field} />
            ),
          )}
        </fieldset>
      ))}
    </div>
  );
}

type FieldProps = Props & { field: FieldSpec };

function Field({ field, values, errors, onChange, onFocus }: FieldProps) {
  const error = errors[field.id];
  const describedBy = [field.hint && `${field.id}-hint`, error && `${field.id}-error`].filter(Boolean).join(" ");
  const control = {
    id: field.id,
    value: values[field.id] ?? "",
    required: field.required,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy || undefined,
    onChange: (event: { target: { value: string } }) => onChange(field.id, event.target.value),
    onFocus: () => onFocus(field.id),
    className: inputClass,
  };
  return (
    <div>
      <Label field={field} htmlFor={field.id} />
      {field.hint && <p id={`${field.id}-hint`} className="text-sm text-muted">{field.hint}</p>}
      {field.kind === "multiline" ? (
        <textarea {...control} rows={3} />
      ) : (
        <input {...control} type={field.kind === "date" ? "date" : "text"} />
      )}
      <FieldError field={field.id} error={error} />
    </div>
  );
}

/** A number of years, or "open" for no fixed end. Picking "years" restores a year count. */
function TermField({ field, values, errors, onChange, onFocus }: FieldProps) {
  const value = values[field.id] ?? "";
  const open = value === "open";
  const error = errors[field.id];
  const radio = (fixed: boolean) => ({
    type: "radio",
    name: field.id,
    checked: fixed !== open,
    onChange: () => onChange(field.id, fixed ? field.default || "1" : "open"),
    onFocus: () => onFocus(field.id),
    className: "size-4 accent-desk",
  });
  return (
    <fieldset>
      <legend className="font-medium">
        {field.label}
        {!field.required && <span className="font-normal text-muted"> (optional)</span>}
      </legend>
      {field.hint && <p id={`${field.id}-hint`} className="text-sm text-muted">{field.hint}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <input {...radio(true)} />
          Number of years from the Effective Date
        </label>
        <input
          id={field.id}
          type="text"
          inputMode="numeric"
          aria-label={`${field.label}: number of years`}
          value={open ? "" : value}
          disabled={open}
          aria-invalid={Boolean(error)}
          aria-describedby={[field.hint && `${field.id}-hint`, error && `${field.id}-error`].filter(Boolean).join(" ") || undefined}
          onChange={(event) => onChange(field.id, event.target.value)}
          onFocus={() => onFocus(field.id)}
          className="w-16 rounded border border-field bg-white px-2 py-1 text-base text-black disabled:opacity-50 aria-invalid:border-error"
        />
      </div>
      <FieldError field={field.id} error={error} />
      <label className="mt-2 flex items-center gap-2">
        <input {...radio(false)} />
        {field.openLabel ?? "No fixed end"}
      </label>
    </fieldset>
  );
}

function Label({ field, htmlFor }: { field: FieldSpec; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="font-medium">
      {field.label}
      {!field.required && <span className="font-normal text-muted"> (optional)</span>}
    </label>
  );
}

function FieldError({ field, error }: { field: string; error?: string }) {
  return error ? <p id={`${field}-error`} className="mt-1 text-sm text-error">{error}</p> : null;
}
