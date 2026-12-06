import type { JsfField, Option } from "./types.js";

/** Drops `undefined`/`null` entries: VanJS would otherwise render them as the string "undefined". */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const compact = (props: Record<string, unknown>): Record<string, any> =>
  Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined && v !== null));

/** The JSON Schema node of the field, as declared under its parent. */
export const schemaOf = (field: JsfField): Record<string, unknown> => {
  const scoped = field.scopedJsonSchema as { properties?: Record<string, Record<string, unknown>> } | undefined;
  return scoped?.properties?.[field.name] ?? {};
};

/** Options of a field: json-schema-form's (oneOf, anyOf, enum), else an array's `items.enum`. */
export const fieldOptions = (field: JsfField): Option[] => {
  if (Array.isArray(field.options) && field.options.length) return field.options;
  const items = field.items as { enum?: unknown[] } | undefined;
  if (Array.isArray(items?.enum)) {
    return items.enum.map((v) => ({ label: typeof v === "string" ? v : JSON.stringify(v), value: v }));
  }
  return [];
};

export const toText = (v: unknown): string => (v === undefined || v === null ? "" : String(v));

export const num = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);

/** Maps the string a DOM control reports back to the option's real value (keeps numbers numbers). */
export const optionLookup = (options: Option[]) => {
  const byKey = new Map(options.map((o) => [String(o.value), o.value]));
  return (raw: string): unknown => (raw === "" ? undefined : byKey.has(raw) ? byKey.get(raw) : raw);
};

export const template = (s: string, vars: Record<string, string | number>): string =>
  s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

/**
 * Keys a per-field setting (layout, validator, option source) is looked up by, most specific
 * first: the dotted path, the path with list indexes as `*` (`people.*.name`), the name.
 */
export const fieldKeys = (path: readonly string[]): string[] => [...new Set([
  path.join("."),
  path.map((s) => (/^\d+$/.test(s) ? "*" : s)).join("."),
  path[path.length - 1],
])];

export const lookupByPath = <T>(map: Record<string, T>, path: readonly string[]): T | undefined => {
  for (const key of fieldKeys(path)) if (Object.hasOwn(map, key)) return map[key];
  return undefined;
};
