/**
 * Form-wide error messages, per JSON Schema keyword. json-schema-form reports errors as plain
 * text, without the keyword that failed, so translating its messages afterwards would mean
 * matching English strings. Instead every subschema gets an `x-jsf-errorMessage` built from
 * these templates before json-schema-form sees it; one the schema already declares wins.
 */

/**
 * A message per keyword (`required`, `minLength`, `format`...). A string may name keywords of
 * the same subschema in braces (`"At least {minLength} characters"`); a function receives the
 * subschema and returns the message, or nothing to keep json-schema-form's.
 */
export type JsfErrorMessages = Record<string, string | ((schema: Record<string, unknown>) => string | undefined)>;

/** Keys whose values are subschemas, or maps or lists of them. */
const SUBSCHEMA = ["items", "additionalProperties", "not", "if", "then", "else", "contains", "propertyNames"];
const SUBSCHEMA_MAPS = ["properties", "patternProperties", "dependentSchemas", "$defs", "definitions"];
const SUBSCHEMA_LISTS = ["allOf", "anyOf", "oneOf", "prefixItems"];

const isSchema = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function messagesFor(node: Record<string, unknown>, messages: JsfErrorMessages): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [keyword, message] of Object.entries(messages)) {
    if (typeof message === "function") {
      const text = message(node);
      if (typeof text === "string") out[keyword] = text;
      continue;
    }
    // A template naming a keyword this subschema lacks would print the placeholder: skip it here.
    let complete = true;
    const text = message.replace(/\{(\w+)\}/g, (_, k: string) => {
      if (node[k] === undefined) complete = false;
      return String(node[k]);
    });
    if (complete) out[keyword] = text;
  }
  return out;
}

/** A copy of `schema` with the messages merged into every subschema below the root. */
export function withErrorMessages<T extends object>(schema: T, messages: JsfErrorMessages): T {
  const walk = (node: unknown, isRoot: boolean): unknown => {
    if (!isSchema(node)) return node;
    const out: Record<string, unknown> = { ...node };
    if (!isRoot) {
      const own = isSchema(node["x-jsf-errorMessage"]) ? node["x-jsf-errorMessage"] : {};
      out["x-jsf-errorMessage"] = { ...messagesFor(node, messages), ...own };
    }
    for (const k of SUBSCHEMA) if (k in node) out[k] = walk(node[k], false);
    for (const k of SUBSCHEMA_MAPS) {
      if (isSchema(node[k])) out[k] = Object.fromEntries(Object.entries(node[k]).map(([name, s]) => [name, walk(s, false)]));
    }
    for (const k of SUBSCHEMA_LISTS) {
      if (Array.isArray(node[k])) out[k] = (node[k] as unknown[]).map((s) => walk(s, false));
    }
    return out;
  };
  return walk(schema, true) as T;
}
