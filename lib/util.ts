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

export const toText = (v: unknown): string => (v === undefined || v === null ? "" : String(v));

export const num = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);

/** Maps the string a DOM control reports back to the option's real value (keeps numbers numbers). */
export const optionLookup = (options: Option[]) => {
  const byKey = new Map(options.map((o) => [String(o.value), o.value]));
  return (raw: string): unknown => (raw === "" ? undefined : byKey.has(raw) ? byKey.get(raw) : raw);
};

export const template = (s: string, vars: Record<string, string | number>): string =>
  s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
