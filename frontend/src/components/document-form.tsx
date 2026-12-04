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
  "mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-base text-ink focus:border-brand-blue aria-invalid:border-error";

export function DocumentForm(props: Props) {
  const { spec } = props;
  const groups = [
    { legend: "Key terms", fields: spec.fields.filter((field) => !field.party) },
    ...spec.parties.map((party, index) => ({
      legend: party,
      fields: spec.fields.filter((field) => field.party === index + 1),
    })),
  ];
  return (
    <div className="space-y-10" onBlur={props.onBlur}>
      {groups.map((group) => (
        <fieldset key={group.legend} className="space-y-5">
          <legend className="text-xl font-semibold text-brand-navy">{group.legend}</legend>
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
  const control = {
    id: field.id,
    value: values[field.id] ?? "",
    required: field.required,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy(field, error),
    onChange: (event: { target: { value: string } }) => onChange(field.id, event.target.value),
    onFocus: () => onFocus(field.id),
    className: inputClass,
  };
  return (
    <div>
      <Label field={field} as="label" />
      <Hint field={field} />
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
    className: "size-4 accent-brand-blue",
  });
  return (
    <fieldset>
      <Label field={field} as="legend" />
      <Hint field={field} />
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
          aria-describedby={describedBy(field, error)}
          onChange={(event) => onChange(field.id, event.target.value)}
          onFocus={() => onFocus(field.id)}
          className="w-16 rounded-md border border-line bg-white px-2 py-1 text-base text-ink focus:border-brand-blue disabled:opacity-50 aria-invalid:border-error"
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

/** A field's name, as the label of its input or the legend of its group of inputs. */
function Label({ field, as: Tag }: { field: FieldSpec; as: "label" | "legend" }) {
  return (
    <Tag htmlFor={Tag === "label" ? field.id : undefined} className="font-medium">
      {field.label}
      {!field.required && <span className="font-normal text-muted"> (optional)</span>}
    </Tag>
  );
}

function Hint({ field }: { field: FieldSpec }) {
  return field.hint ? <p id={`${field.id}-hint`} className="text-sm text-muted">{field.hint}</p> : null;
}

/** Links an input to its hint and error message. */
function describedBy(field: FieldSpec, error?: string): string | undefined {
  return [field.hint && `${field.id}-hint`, error && `${field.id}-error`].filter(Boolean).join(" ") || undefined;
}

function FieldError({ field, error }: { field: string; error?: string }) {
  return error ? <p id={`${field}-error`} className="mt-1 text-sm text-error">{error}</p> : null;
}
