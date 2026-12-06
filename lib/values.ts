export type Path = readonly string[];

type Container = Record<string, unknown> | unknown[];

const isContainer = (v: unknown): v is Container => typeof v === "object" && v !== null;
const isIndex = (key: string) => /^\d+$/.test(key);

export function getIn(obj: unknown, path: Path): unknown {
  let cur = obj;
  for (const key of path) {
    if (!isContainer(cur)) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

/** Sets `value` at `path`, creating objects (or arrays, for numeric keys) on the way. `undefined` deletes. */
export function setIn(obj: Record<string, unknown>, path: Path, value: unknown): void {
  let cur: Container = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    let next: unknown = (cur as Record<string, unknown>)[key];
    if (!isContainer(next)) {
      if (value === undefined) return;
      next = isIndex(path[i + 1]) ? [] : {};
      (cur as Record<string, unknown>)[key] = next;
    }
    cur = next as Container;
  }
  const last = path[path.length - 1];
  if (value === undefined) {
    if (!Array.isArray(cur)) delete (cur as Record<string, unknown>)[last];
    else (cur as unknown[])[Number(last)] = undefined;
  } else {
    (cur as Record<string, unknown>)[last] = value;
  }
}

/**
 * Copies objects and arrays, sharing everything else. Values may hold a file's whole content
 * as a string; copying containers only keeps a revalidation per keystroke cheap.
 */
export const clone = <T>(v: T): T => {
  if (Array.isArray(v)) return v.map(clone) as T;
  if (isContainer(v) && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T;
  }
  return v;
};

/** Coerces an empty input to `undefined`, so an optional field left blank is absent, not `""`. */
export const emptyToUndefined = (v: unknown): unknown => (v === "" || v === null ? undefined : v);

/** Structural equality of form values; a key holding `undefined` counts as absent. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (!isContainer(a) || !isContainer(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (!deepEqual(x[k], y[k])) return false;
  }
  return true;
}
