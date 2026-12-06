type Node = Record<string, unknown>;

const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Rewrites two schema shapes json-schema-form (0.12) cannot handle, without changing what the
 * schema accepts:
 *
 * - `x-jsf-presentation.inputType: "date"` without `format: "date"` throws inside its validation,
 *   which it swallows: every field of the form then validates as correct. `format: "date"` is
 *   added.
 * - `type: "integer"` with `oneOf`/`anyOf` options makes `createHeadlessForm` fail outright. The
 *   options' `const` values already pin the value, so the type becomes `number`.
 *
 * Returns a copy; the caller's schema is not modified.
 */
export function normalizeSchema<T>(schema: T): T {
  if (Array.isArray(schema)) return schema.map(normalizeSchema) as T;
  if (!isNode(schema)) return schema;
  const out: Node = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, normalizeSchema(v)]));
  const presentation = out["x-jsf-presentation"];
  if (isNode(presentation) && presentation.inputType === "date" && out.format === undefined) {
    out.format = "date";
  }
  if (out.type === "integer" && (Array.isArray(out.oneOf) || Array.isArray(out.anyOf))) {
    out.type = "number";
  }
  return out as T;
}
