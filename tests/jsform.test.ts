import { describe, expect, it } from "vitest";
import van from "vanjs-core";
import { jsform, type JsfConfig, type Widget } from "../lib/index";

const { input } = van.tags;

/** VanJS applies reactive updates asynchronously. */
const settle = () => new Promise((r) => setTimeout(r, 20));

const mount = (schema: object, extra: Record<string, unknown> = {}) => {
  const config: JsfConfig = (extra.config as JsfConfig) ?? { initialValues: {} };
  const isValid = van.state<boolean | undefined>(undefined);
  const el = jsform({ schema, config, isValid: isValid as never, ...extra });
  document.body.replaceChildren(el);
  return { el, config, isValid };
};

const field = (el: HTMLElement, name: string) =>
  el.querySelector(`[name="${name}"]`) as HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;

const type = (target: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  target.value = value;
  target.dispatchEvent(new Event("input", { bubbles: true }));
};

const choose = (target: HTMLSelectElement | HTMLInputElement, value?: string | boolean) => {
  if (typeof value === "boolean") (target as HTMLInputElement).checked = value;
  else if (value !== undefined) target.value = value;
  target.dispatchEvent(new Event("change", { bubbles: true }));
};

const submit = (el: HTMLFormElement) => el.dispatchEvent(new Event("submit", { cancelable: true }));

describe("nested fieldsets", () => {
  const schema = {
    type: "object",
    properties: {
      address: {
        type: "object",
        title: "Address",
        properties: {
          kind: { type: "string", title: "Kind", oneOf: [{ const: "home", title: "Home" }, { const: "work", title: "Work" }] },
          company: { type: "string", title: "Company" },
        },
        required: ["kind"],
        allOf: [{
          if: { properties: { kind: { const: "work" } }, required: ["kind"] },
          then: { required: ["company"] },
          else: { properties: { company: false } },
        }],
      },
    },
    required: ["address"],
  };

  it("stores nested values, validates them and applies nested conditions", async () => {
    const { el, config, isValid } = mount(schema);
    expect(isValid.val).toBe(false);
    const company = el.querySelector('[name="address.company"]')!.closest("div.jsf-hidden, div")!;
    expect(company.className).toContain("jsf-hidden");

    choose(el.querySelector('input[name="address.kind"][value="work"]') as HTMLInputElement, true);
    await settle();
    expect(config.formValues).toEqual({ address: { kind: "work" } });
    expect(isValid.val).toBe(false);
    expect(el.querySelector('[name="address.company"]')!.parentElement!.className).not.toContain("jsf-hidden");

    type(field(el, "address.company"), "ACME");
    await settle();
    expect(config.formValues).toEqual({ address: { kind: "work", company: "ACME" } });
    expect(isValid.val).toBe(true);
  });

  it("accepts nested and dotted initial values", () => {
    const nested = mount(schema, { config: { initialValues: { address: { kind: "home" } } } });
    expect(nested.isValid.val).toBe(true);
    const dotted = mount(schema, { config: { initialValues: { "address.kind": "home" } } });
    expect(dotted.config.formValues).toEqual({ address: { kind: "home" } });
  });
});

describe("values", () => {
  it("keeps falsy initial values and defaults", () => {
    const { el, config } = mount({
      type: "object",
      properties: {
        count: { type: "number", title: "Count", default: 0 },
        ratio: { type: "number", title: "Ratio" },
        note: { type: "string", title: "Note", "x-jsf-presentation": { inputType: "textarea" } },
      },
    }, { config: { initialValues: { ratio: 0, note: "hello" } } });
    expect(config.formValues).toEqual({ count: 0, ratio: 0, note: "hello" });
    expect(field(el, "count").value).toBe("0");
    expect(field(el, "note").value).toBe("hello");
  });

  it("treats an empty optional number as absent, not as an error", async () => {
    const { el, config, isValid } = mount({
      type: "object",
      properties: { age: { type: "number", title: "Age" } },
    }, { config: { initialValues: { age: 3 } } });
    type(field(el, "age"), "");
    await settle();
    expect(config.formValues).toEqual({});
    expect(isValid.val).toBe(true);
  });

  it("reassigns config.formValues on mount and on every change", async () => {
    const assigned: unknown[] = [];
    const config = new Proxy({ initialValues: {} } as JsfConfig, {
      set(t, prop, value) {
        (t as Record<string | symbol, unknown>)[prop] = value;
        if (prop === "formValues") assigned.push(value);
        return true;
      },
    });
    const { el } = mount({ type: "object", properties: { a: { type: "string", title: "A" } } }, { config });
    expect(assigned.length).toBe(1);
    type(field(el, "a"), "x");
    expect(assigned.at(-1)).toEqual({ a: "x" });
  });

  it("leaves hidden fields out of the values but keeps what was typed", async () => {
    const { el, config } = mount({
      type: "object",
      properties: {
        has_pet: { type: "string", title: "Pet?", oneOf: [{ const: "yes", title: "Yes" }, { const: "no", title: "No" }] },
        pet_name: { type: "string", title: "Name" },
      },
      allOf: [{
        if: { properties: { has_pet: { const: "yes" } }, required: ["has_pet"] },
        then: { required: ["pet_name"] },
        else: { properties: { pet_name: false } },
      }],
    }, { config: { initialValues: { has_pet: "yes", pet_name: "Simon" } } });
    expect(config.formValues).toEqual({ has_pet: "yes", pet_name: "Simon" });
    choose(el.querySelector('input[value="no"]') as HTMLInputElement, true);
    expect(config.formValues).toEqual({ has_pet: "no" });
    choose(el.querySelector('input[value="yes"]') as HTMLInputElement, true);
    expect(config.formValues).toEqual({ has_pet: "yes", pet_name: "Simon" });
  });
});

describe("errors", () => {
  const schema = {
    type: "object",
    properties: { a: { type: "string", title: "A" }, b: { type: "string", title: "B" } },
    required: ["a", "b"],
  };

  it("shows an error once the field is touched, and every error after a submit", async () => {
    const { el } = mount(schema);
    const errorOf = (n: string) => document.getElementById(`${field(el, n).id}-error`)!.textContent;
    await settle();
    expect(errorOf("a")).toBe("");
    type(field(el, "a"), "x");
    type(field(el, "a"), "");
    await settle();
    expect(errorOf("a")).not.toBe("");
    expect(errorOf("b")).toBe("");
    submit(el);
    await settle();
    expect(errorOf("b")).not.toBe("");
    expect(field(el, "b").getAttribute("aria-invalid")).toBe("true");
  });

  it("validate() reports validity and reveals errors", () => {
    const { el } = mount(schema);
    expect(el.jsf.validate()).toBe(false);
  });
});

describe("choice widgets", () => {
  it("select starts on an empty option and maps numeric values back", async () => {
    const { el, config } = mount({
      type: "object",
      properties: {
        size: { type: "number", title: "Size", oneOf: [{ const: 1, title: "S" }, { const: 2, title: "M" }], "x-jsf-presentation": { inputType: "select" } },
        color: { type: "string", title: "Color", oneOf: [{ const: "r", title: "Red" }, { const: "g", title: "Green" }], "x-jsf-presentation": { inputType: "select" } },
      },
    }, { config: { initialValues: { color: "g" } } });
    expect(field(el, "size").value).toBe("");
    expect(field(el, "color").value).toBe("g");
    choose(field(el, "size"), "2");
    expect(config.formValues).toEqual({ size: 2, color: "g" });
  });

  it("boolean checkbox starts false; `const: true` makes it one that must be checked", async () => {
    const { el, config, isValid } = mount({
      type: "object",
      properties: {
        agree: { type: "boolean", const: true, title: "Agree", "x-jsf-presentation": { inputType: "checkbox" } },
        news: { type: "boolean", title: "News", "x-jsf-presentation": { inputType: "checkbox", variant: "switch" } },
      },
      required: ["agree"],
    });
    expect(config.formValues).toEqual({ agree: false, news: false });
    expect(isValid.val).toBe(false);
    expect(field(el, "news").getAttribute("role")).toBe("switch");
    choose(field(el, "agree"), true);
    expect(config.formValues).toEqual({ agree: true, news: false });
    expect(isValid.val).toBe(true);
  });

  it("array with options renders a checkbox group", () => {
    const { el, config } = mount({
      type: "object",
      properties: {
        tags: { type: "array", title: "Tags", items: { anyOf: [{ const: "a", title: "A" }, { const: "b", title: "B" }, { const: "c", title: "C" }] } },
      },
    });
    const boxes = el.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="tags"]');
    expect(boxes.length).toBe(3);
    choose(boxes[2], true);
    choose(boxes[0], true);
    expect(config.formValues).toEqual({ tags: ["a", "c"] });
  });
});

describe("text-like widgets", () => {
  it("infers email from format and renders HTML5 types with their attributes", () => {
    const { el } = mount({
      type: "object",
      properties: {
        mail: { type: "string", format: "email", title: "Mail" },
        site: { type: "string", title: "Site", maxLength: 50, "x-jsf-presentation": { inputType: "url", placeholder: "https://" } },
        n: { type: "integer", title: "N", minimum: 1, maximum: 9 },
        locked: { type: "string", title: "Locked", readOnly: true },
      },
    });
    expect(field(el, "mail").type).toBe("email");
    expect(field(el, "site").type).toBe("url");
    expect(field(el, "site").placeholder).toBe("https://");
    expect(field(el, "site").maxLength).toBe(50);
    expect(field(el, "n").step).toBe("1");
    expect(field(el, "n").min).toBe("1");
    expect(field(el, "locked").readOnly).toBe(true);
    expect(el.outerHTML).not.toContain("undefined");
    expect(el.noValidate).toBe(true);
    expect(el.className).toBe("jsf-form");
    expect(el.hasAttribute("schema")).toBe(false);
  });

  it("date is a native date input", () => {
    const { el } = mount({ type: "object", properties: { d: { type: "string", format: "date", title: "D" } } });
    expect(field(el, "d").type).toBe("date");
    expect(el.querySelector("link")).toBeNull();
  });
});

describe("arrays", () => {
  it("scalar list honours minItems and maxItems", async () => {
    const { el, config } = mount({
      type: "object",
      properties: { ports: { type: "array", title: "Ports", minItems: 1, maxItems: 2, items: { type: "number" } } },
    });
    expect(config.formValues).toEqual({ ports: [0] });
    const add = el.querySelector(".jsf-array-add") as HTMLButtonElement;
    add.click();
    await settle();
    expect(config.formValues).toEqual({ ports: [0, 0] });
    expect(add.disabled).toBe(true);
    type(field(el, "ports.1"), "8080");
    expect(config.formValues).toEqual({ ports: [0, 8080] });
  });

  it("group-array edits a list of objects and reports item errors", async () => {
    const { el, config, isValid } = mount({
      type: "object",
      properties: {
        people: {
          type: "array",
          title: "People",
          items: { type: "object", properties: { n: { type: "string", title: "N" }, age: { type: "number", title: "Age", default: 18 } }, required: ["n"] },
        },
      },
    });
    expect(config.formValues).toEqual({ people: [] });
    (el.querySelector(".jsf-array-add") as HTMLButtonElement).click();
    await settle();
    expect(config.formValues).toEqual({ people: [{ age: 18 }] });
    expect(isValid.val).toBe(false);
    type(field(el, "people.0.n"), "Ann");
    expect(config.formValues).toEqual({ people: [{ age: 18, n: "Ann" }] });
    expect(isValid.val).toBe(true);
    (el.querySelector(".jsf-array-remove") as HTMLButtonElement).click();
    await settle();
    expect(config.formValues).toEqual({ people: [] });
    expect(field(el, "people.0.n")).toBeNull();
  });
});

describe("api", () => {
  it("gives every form its own ids", () => {
    const schema = { type: "object", properties: { a: { type: "string", title: "A" } } };
    const one = jsform({ schema });
    const two = jsform({ schema });
    document.body.replaceChildren(one, two);
    const [a1, a2] = [field(one, "a"), field(two, "a")];
    expect(a1.id).not.toBe(a2.id);
    expect(one.querySelector("label")!.getAttribute("for")).toBe(a1.id);
  });

  it("custom widgets override built-ins and can be picked per field", () => {
    const upper: Widget = (ctx) => input({
      name: ctx.path.join("."),
      class: "upper",
      oninput: (e: Event) => ctx.setValue((e.target as HTMLInputElement).value.toUpperCase()),
    });
    const { el, config } = mount({
      type: "object",
      properties: {
        a: { type: "string", title: "A", "x-jsf-presentation": { inputType: "text", widget: "upper" } },
        b: { type: "string", title: "B", "x-jsf-presentation": { inputType: "slug" } },
      },
    }, { widgets: { upper, slug: upper } });
    type(field(el, "a"), "abc");
    type(field(el, "b"), "x");
    expect(config.formValues).toEqual({ a: "ABC", b: "X" });
  });

  it("setValues and reset re-render the fields", async () => {
    const { el } = mount(
      { type: "object", properties: { a: { type: "string", title: "A" } } },
      { config: { initialValues: { a: "one" } } },
    );
    el.jsf.setValues({ a: "two" });
    expect(field(el, "a").value).toBe("two");
    expect(el.jsf.getValues()).toEqual({ a: "two" });
    el.jsf.reset();
    expect(field(el, "a").value).toBe("one");
  });
});

describe("file", () => {
  const schema = {
    type: "object",
    properties: {
      data: { type: "string", title: "Data", "x-jsf-presentation": { inputType: "file", accept: ".csv", maxSizeMB: 1 } },
    },
  };
  const pick = (el: HTMLElement, file: File) => {
    const fileInput = el.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
    fileInput.dispatchEvent(new Event("change"));
  };

  it("reads a text file and stores its metadata next to the value", async () => {
    const assigned: Record<string, unknown>[] = [];
    const config = new Proxy({ initialValues: {} } as JsfConfig, {
      set(t, prop, value) {
        (t as Record<string | symbol, unknown>)[prop] = value;
        if (prop === "formValues") assigned.push(value);
        return true;
      },
    });
    const { el } = mount(schema, { config });
    pick(el, new File(["a,b\n1,2"], "x.csv", { type: "text/csv" }));
    await settle();
    expect(assigned.at(-1)).toEqual({
      data: "a,b\n1,2", data__fileName: "x.csv", data__fileSize: "7", data__fileType: "text/csv",
    });
    (el.querySelector(".jsf-file-clear") as HTMLButtonElement).click();
    expect(assigned.at(-1)).toEqual({});
  });

  it("rejects a file over maxSizeMB and keeps the form invalid", async () => {
    const { el, isValid } = mount(schema);
    pick(el, new File([new Uint8Array(2 * 1024 * 1024)], "big.csv"));
    await settle();
    expect(isValid.val).toBe(false);
    expect(el.textContent).toContain("maximum size of 1 MB");
  });
});

describe("json-schema-form 0.12 regressions stay fixed", () => {
  it("a date field without format does not disable validation of the whole form", () => {
    const { el, isValid } = mount({
      type: "object",
      properties: {
        d: { type: "string", title: "D", "x-jsf-presentation": { inputType: "date" } },
        mail: { type: "string", format: "email", title: "Mail" },
      },
    }, { config: { initialValues: { mail: "not-an-email" } } });
    expect(isValid.val).toBe(false);
    type(field(el, "mail"), "a@b.co");
    expect(isValid.val).toBe(true);
  });

  it("an integer with options renders instead of breaking the form", () => {
    const { el, config } = mount({
      type: "object",
      properties: {
        level: { type: "integer", title: "Level", oneOf: [{ const: 1, title: "One" }, { const: 2, title: "Two" }], "x-jsf-presentation": { inputType: "radio" } },
      },
    });
    choose(el.querySelector('input[value="2"]') as HTMLInputElement, true);
    expect(config.formValues).toEqual({ level: 2 });
  });

  it("a schema json-schema-form rejects throws an error that names vanjs-jsf", () => {
    expect(() => jsform({
      schema: { type: "object", properties: { a: { type: "string" } } },
      config: { customJsonLogicOps: { broken: 1 } },
    })).toThrow(/vanjs-jsf: json-schema-form rejected the schema/);
  });
});

describe("options from enum", () => {
  it("a string enum renders a select, an array of enum items a checkbox group", () => {
    const { el, config } = mount({
      type: "object",
      properties: {
        level: { type: "string", title: "Level", enum: ["low", "high"] },
        days: { type: "array", title: "Days", items: { type: "string", enum: ["mon", "tue", "wed"] } },
      },
    });
    expect(field(el, "level").tagName).toBe("SELECT");
    choose(field(el, "level"), "high");
    const boxes = el.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="days"]');
    expect(boxes.length).toBe(3);
    choose(boxes[1], true);
    expect(config.formValues).toEqual({ level: "high", days: ["tue"] });
  });
});

describe("conditions inside group-array items", () => {
  it("shows and hides an item's sub-fields from that item's own values", async () => {
    const { el, config, isValid } = mount({
      type: "object",
      properties: {
        people: {
          type: "array",
          title: "People",
          items: {
            type: "object",
            properties: {
              kind: { type: "string", title: "Kind", oneOf: [{ const: "a", title: "A" }, { const: "b", title: "B" }] },
              extra: { type: "string", title: "Extra" },
            },
            allOf: [{
              if: { properties: { kind: { const: "b" } }, required: ["kind"] },
              then: { required: ["extra"] },
              else: { properties: { extra: false } },
            }],
          },
        },
      },
    }, { config: { initialValues: { people: [{ kind: "a", extra: "kept" }, { kind: "b" }] } } });
    await settle();
    const container = (n: string) => field(el, n).closest("div")!.className;
    expect(container("people.0.extra")).toContain("jsf-hidden");
    expect(container("people.1.extra")).not.toContain("jsf-hidden");
    // Hidden values are not submitted nor rejected; the visible required one is.
    expect(config.formValues).toEqual({ people: [{ kind: "a" }, { kind: "b" }] });
    expect(isValid.val).toBe(false);
    type(field(el, "people.1.extra"), "x");
    await settle();
    expect(isValid.val).toBe(true);
    choose(el.querySelector('input[name="people.0.kind"][value="b"]') as HTMLInputElement, true);
    await settle();
    expect(container("people.0.extra")).not.toContain("jsf-hidden");
    expect(config.formValues).toEqual({ people: [{ kind: "b", extra: "kept" }, { kind: "b", extra: "x" }] });
  });
});

describe("form class", () => {
  it("keeps the caller's class next to jsf-form, static or reactive", async () => {
    const schema = { type: "object", properties: { a: { type: "string", title: "A" } } };
    expect(jsform({ schema, class: "grid grid-cols-2" }).className).toBe("jsf-form grid grid-cols-2");
    const mode = van.state("light");
    const el = jsform({ schema, class: mode });
    document.body.replaceChildren(el);
    mode.val = "dark";
    await settle();
    expect(el.className).toBe("jsf-form dark");
  });
});
