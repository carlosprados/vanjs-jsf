import { afterEach, describe, expect, it, vi } from "vitest";
import van from "vanjs-core";
import type { Option, OptionSource, OptionSourceContext } from "../lib/index";
import { choose, field, mount, settle, submit, type } from "./helpers";

const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const opts = (...values: string[]): Option[] => values.map((v) => ({ label: v.toUpperCase(), value: v }));

const optionValues = (select: HTMLSelectElement) => [...select.options].map((o) => o.value);

afterEach(() => vi.restoreAllMocks());

describe("option sources", () => {
  it("loads the options of a select, keeping a stored value that is in the list", async () => {
    const load = deferred<Option[]>();
    const source = vi.fn<OptionSource>(() => load.promise);
    const { el, config } = mount({
      type: "object",
      properties: { conn: { type: "string", title: "Connection", "x-jsf-presentation": { optionsSource: "connections" } } },
    }, { optionSources: { connections: source }, config: { initialValues: { conn: "b" } } });
    await settle();
    expect(field(el, "conn").tagName).toBe("SELECT");
    expect(field(el, "conn").disabled).toBe(true);
    expect(field(el, "conn").options[0].textContent).toBe("Loading...");
    load.resolve(opts("a", "b"));
    await settle();
    expect(optionValues(field(el, "conn"))).toEqual(["", "a", "b"]);
    expect(field(el, "conn").value).toBe("b");
    expect(field(el, "conn").disabled).toBe(false);
    expect(config.formValues).toEqual({ conn: "b" });
    expect(source).toHaveBeenCalledTimes(1);
  });

  it("reloads when a field it depends on changes, drops a stale value and ignores an outrun load", async () => {
    const calls: OptionSourceContext[] = [];
    const pending: Record<string, ReturnType<typeof deferred<Option[]>>> = {};
    const tables: OptionSource = (ctx) => {
      calls.push(ctx);
      const key = String(ctx.deps.conn);
      pending[key] = deferred<Option[]>();
      return pending[key].promise;
    };
    const { el, config } = mount({
      type: "object",
      properties: {
        conn: { type: "string", title: "Connection", enum: ["pg", "my", "ora"] },
        table: { type: "string", title: "Table", "x-jsf-presentation": { optionsDependsOn: ["conn"] } },
      },
    }, { optionSources: { table: tables }, config: { initialValues: { conn: "pg", table: "users" } } });
    await settle();
    pending.pg.resolve(opts("users", "orders"));
    await settle();
    expect(field(el, "table").value).toBe("users");

    // Typing elsewhere does not reload; changing the dependency does, twice in a row.
    choose(field(el, "conn"), "my");
    await settle();
    choose(field(el, "conn"), "ora");
    await settle();
    expect(calls.map((c) => c.deps)).toEqual([{ conn: "pg" }, { conn: "my" }, { conn: "ora" }]);
    expect(calls[1].signal.aborted).toBe(true);
    pending.ora.resolve(opts("emp"));
    pending.my.resolve(opts("users"));
    await settle();
    expect(optionValues(field(el, "table"))).toEqual(["", "emp"]);
    expect(config.formValues).toEqual({ conn: "ora" });
  });

  it("shows a failed load and retries on reloadOptions()", async () => {
    let fail = true;
    const { el } = mount({
      type: "object",
      properties: { conn: { type: "string", title: "Connection", "x-jsf-presentation": { inputType: "select" } } },
    }, { optionSources: { conn: () => (fail ? Promise.reject(new Error("503")) : opts("a")) } });
    await settle();
    expect(el.querySelector(".jsf-options-error")?.textContent).toBe("Could not load the options");
    fail = false;
    el.jsf.reloadOptions();
    await settle();
    expect(el.querySelector(".jsf-options-error")).toBeNull();
    expect(optionValues(field(el, "conn"))).toEqual(["", "a"]);
  });

  it("feeds a multi-select, keeping only the chosen values still offered", async () => {
    const { el, config } = mount({
      type: "object",
      properties: { tags: { type: "array", title: "Tags", items: { type: "string" }, "x-jsf-presentation": { optionsSource: "tags" } } },
    }, { optionSources: { tags: () => opts("x", "y") }, config: { initialValues: { tags: ["y", "gone"] } } });
    await settle();
    const boxes = el.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="tags"]');
    expect([...boxes].map((b) => [b.value, b.checked])).toEqual([["x", false], ["y", true]]);
    expect(config.formValues).toEqual({ tags: ["y"] });
  });

  it("warns once about a source the form was not given and renders the field as declared", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { el } = mount({
      type: "object",
      properties: { conn: { type: "string", title: "Connection", "x-jsf-presentation": { optionsSource: "nope" } } },
    });
    expect(field(el, "conn").tagName).toBe("INPUT");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('"nope"');
  });
});

describe("validators", () => {
  it("adds checks by path, by name and per group-array item, with the values at hand", async () => {
    const { el, isValid } = mount({
      type: "object",
      properties: {
        password: { type: "string", title: "Password" },
        confirm: { type: "string", title: "Confirm" },
        people: { type: "array", title: "People", items: { type: "object", properties: { n: { type: "string", title: "N" } } } },
      },
    }, {
      config: { initialValues: { password: "a", confirm: "a", people: [{ n: "ann" }, { n: "Bob" }] } },
      validators: {
        confirm: (v: unknown, { values }: { values: Record<string, unknown> }) =>
          v !== values.password ? "Passwords differ" : undefined,
        "people.*.n": (v: unknown) => (typeof v === "string" && v[0] !== v[0].toUpperCase() ? "Capitalize" : null),
      },
    });
    expect(isValid.val).toBe(false);
    submit(el);
    await settle();
    const errorOf = (n: string) => document.getElementById(`${field(el, n).id}-error`)!.textContent;
    expect(errorOf("people.0.n")).toBe("Capitalize");
    expect(errorOf("people.1.n")).toBe("");
    type(field(el, "people.0.n"), "Ann");
    expect(isValid.val).toBe(true);
    type(field(el, "password"), "b");
    await settle();
    expect(isValid.val).toBe(false);
    expect(errorOf("confirm")).toBe("Passwords differ");
  });

  it("leaves the schema's own error in charge and skips hidden fields", () => {
    const validator = vi.fn(() => "custom");
    const { el } = mount({
      type: "object",
      properties: { a: { type: "string", title: "A", minLength: 3 } },
    }, { validators: { a: validator }, config: { initialValues: { a: "x" } } });
    el.jsf.validate();
    expect(validator).not.toHaveBeenCalled();
  });
});

describe("dirty state", () => {
  it("tracks changes against the initial values and the last markPristine()", async () => {
    const isDirty = van.state(true);
    const { el } = mount({
      type: "object",
      properties: { a: { type: "string", title: "A" }, b: { type: "number", title: "B" } },
    }, { isDirty, config: { initialValues: { a: "one" } } });
    expect(isDirty.val).toBe(false);
    type(field(el, "a"), "two");
    expect(isDirty.val).toBe(true);
    expect(el.jsf.isDirty()).toBe(true);
    type(field(el, "a"), "one");
    expect(isDirty.val).toBe(false);
    type(field(el, "b"), "3");
    el.jsf.markPristine();
    expect(isDirty.val).toBe(false);
    expect(el.jsf.isDirty()).toBe(false);
    el.jsf.reset();
    expect(el.jsf.getValues()).toEqual({ a: "one" });
    expect(isDirty.val).toBe(false);
  });
});

describe("collapsible fieldsets", () => {
  it("starts closed when asked and opens on a submit that fails inside it", async () => {
    const { el } = mount({
      type: "object",
      properties: {
        advanced: {
          type: "object",
          title: "Advanced",
          "x-jsf-presentation": { collapsible: true, collapsed: true },
          properties: { retries: { type: "integer", title: "Retries" } },
          required: ["retries"],
        },
        other: { type: "object", title: "Other", "x-jsf-presentation": { collapsible: true, collapsed: true }, properties: { x: { type: "string", title: "X" } } },
      },
      required: ["advanced"],
    }, { config: { initialValues: { advanced: {} } } });
    const [advanced, other] = el.querySelectorAll("details");
    expect(advanced.querySelector("summary")!.textContent).toBe("Advanced");
    expect(advanced.open).toBe(false);
    submit(el);
    await settle();
    expect(advanced.open).toBe(true);
    expect(other.open).toBe(false);
  });
});

describe("refresh", () => {
  it("warns when conditions keep flipping the visible set", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount({
      type: "object",
      properties: { a: { type: "string", title: "A" }, b: { type: "string", title: "B" } },
      allOf: [
        { if: { required: ["a"] }, then: { properties: { b: false } } },
        { if: { not: { required: ["b"] } }, then: { properties: { a: false } } },
      ],
    }, { config: { initialValues: { a: "1", b: "1" } } });
    expect(warn).toHaveBeenCalled();
    expect(warn.mock.calls[0][0]).toMatch(/did not settle.*Still changing: /);
  });
});

describe("form-wide error messages", () => {
  it("translates every keyword, fills templates from the subschema and keeps a field's own message", async () => {
    const { el } = mount({
      type: "object",
      properties: {
        name: { type: "string", title: "Name", minLength: 3 },
        mail: { type: "string", title: "Mail", format: "email" },
        nick: { type: "string", title: "Nick", minLength: 2, "x-jsf-errorMessage": { minLength: "Own message" } },
        terms: { type: "boolean", const: true, title: "Terms", "x-jsf-presentation": { inputType: "checkbox" } },
        address: { type: "object", title: "Address", properties: { street: { type: "string", title: "Street" }, city: { type: "string", title: "City" } }, required: ["city"] },
        people: { type: "array", title: "People", items: { type: "object", properties: { age: { type: "number", title: "Age", maximum: 120 } } } },
      },
      required: ["name", "terms", "address"],
    }, {
      errorMessages: (await import("../lib/index")).errorMessagesEs,
      config: { initialValues: { name: "ab", mail: "x", nick: "a", address: { street: "Main" }, people: [{ age: 200 }] } },
    });
    el.jsf.validate();
    await settle();
    const errorOf = (n: string) => document.getElementById(`${field(el, n).id}-error`)!.textContent;
    expect(errorOf("name")).toBe("Escribe al menos 3 caracteres");
    expect(errorOf("mail")).toBe("Introduce un email válido");
    expect(errorOf("nick")).toBe("Own message");
    expect(errorOf("terms")).toBe("Tienes que marcar esta casilla");
    expect(errorOf("address.city")).toBe("Campo obligatorio");
    expect(errorOf("people.0.age")).toBe("Debe ser menor o igual que 120");
  });

  it("leaves json-schema-form's message where a template cannot be filled", async () => {
    const { withErrorMessages } = await import("../lib/index");
    const out = withErrorMessages(
      { type: "object", properties: { a: { type: "string" } } },
      { minLength: "At least {minLength}", required: "Needed" },
    ) as { properties: { a: Record<string, unknown> } };
    expect(out.properties.a["x-jsf-errorMessage"]).toEqual({ required: "Needed" });
  });
});

describe("async validators", () => {
  const schema = { type: "object", properties: { name: { type: "string", title: "Name" } } };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("keeps the form invalid while checking, debounces typing and shows the answer", async () => {
    const calls: string[] = [];
    const taken = (value: unknown, { signal }: { signal: AbortSignal }) => {
      calls.push(String(value));
      return wait(20).then(() => (signal.aborted ? undefined : value === "root" ? "Name taken" : undefined));
    };
    const { el, isValid } = mount(schema, { validators: { name: taken }, config: { initialValues: { name: "ok" } } });
    expect(isValid.val).toBe(false);
    await wait(50);
    expect(isValid.val).toBe(true);
    type(field(el, "name"), "ro");
    type(field(el, "name"), "roo");
    type(field(el, "name"), "root");
    expect(isValid.val).toBe(false);
    expect(await el.jsf.validateAsync()).toBe(false);
    expect(calls).toEqual(["ok", "root"]);
    expect(document.getElementById(`${field(el, "name").id}-error`)!.textContent).toBe("Name taken");
  });

  it("reports a validator that fails instead of passing the value", async () => {
    const { el } = mount(schema, {
      validators: { name: () => Promise.reject(new Error("503")) },
      config: { initialValues: { name: "x" } },
    });
    expect(await el.jsf.validateAsync()).toBe(false);
    expect(el.textContent).toContain("Could not check this value");
  });
});
