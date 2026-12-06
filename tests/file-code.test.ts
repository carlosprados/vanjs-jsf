import { describe, expect, it, vi } from "vitest";
import { EditorView } from "codemirror";
import type { JsfConfig } from "../lib/index";
import { codeWidget } from "../lib/code";
import { dateWidget as pikadayDateWidget } from "../lib/pikaday";
import { choose, field, mount, settle, type } from "./helpers";

const fileSchema = (presentation: Record<string, unknown> = {}) => ({
  type: "object",
  properties: {
    kind: { type: "string", title: "Kind", enum: ["file", "none"] },
    data: { type: "string", title: "Data", "x-jsf-presentation": { inputType: "file", ...presentation } },
  },
  allOf: [{ if: { properties: { kind: { const: "none" } }, required: ["kind"] }, then: { properties: { data: false } } }],
});

const pick = (el: HTMLElement, file: File) => {
  const fileInput = el.querySelector('input[type="file"]') as HTMLInputElement;
  Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
  fileInput.dispatchEvent(new Event("change"));
};

/** FileReader finishes on its own schedule. */
const until = async (cond: () => boolean) => {
  for (let i = 0; i < 50 && !cond(); i++) await settle();
};

describe("file widget", () => {
  it("reads a binary file as base64 and a text file as text", async () => {
    const { el, config } = mount(fileSchema());
    pick(el, new File([new Uint8Array([0, 1, 2, 255])], "blob.bin"));
    await until(() => config.formValues?.data !== undefined);
    expect(config.formValues?.data).toBe("AAEC/w==");
    pick(el, new File(["k: v"], "c.yaml"));
    await until(() => config.formValues?.data === "k: v");
    expect(config.formValues?.data__fileName).toBe("c.yaml");
  });

  it("reads as a data URL when asked", async () => {
    const { el, config } = mount(fileSchema({ readAs: "dataURL" }));
    pick(el, new File(["hi"], "a.txt", { type: "text/plain" }));
    await until(() => config.formValues?.data !== undefined);
    expect(String(config.formValues?.data)).toMatch(/^data:text\/plain;base64,aGk=$/);
  });

  it("opens the file picker from the keyboard, unless read-only", () => {
    const open = (presentation: Record<string, unknown>) => {
      const { el } = mount(fileSchema(presentation));
      const fileInput = el.querySelector('input[type="file"]') as HTMLInputElement;
      const click = vi.spyOn(fileInput, "click").mockImplementation(() => {});
      el.querySelector(".jsf-dropzone")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      return click.mock.calls.length;
    };
    expect(open({})).toBe(1);
    expect(open({ readOnly: true })).toBe(0);
  });

  it("leaves the content and its metadata out of the values while the field is hidden", async () => {
    const { el, config } = mount(fileSchema(), { config: { initialValues: { kind: "file" } } as JsfConfig });
    pick(el, new File(["x"], "a.txt"));
    await until(() => config.formValues?.data === "x");
    choose(el.querySelector('[name="kind"]') as HTMLSelectElement, "none");
    expect(config.formValues).toEqual({ kind: "none" });
    choose(el.querySelector('[name="kind"]') as HTMLSelectElement, "file");
    expect(config.formValues).toMatchObject({ data: "x", data__fileName: "a.txt" });
  });
});

describe("code widget (vanjs-jsf/code)", () => {
  const codeSchema = (presentation: Record<string, unknown>, required = false) => ({
    type: "object",
    properties: { c: { type: "string", title: "C", "x-jsf-presentation": { inputType: "code", ...presentation } } },
    required: required ? ["c"] : [],
  });

  /** CodeMirror and its linters load on demand; diagnostics arrive after the linter's delay. */
  const editorOf = async (el: HTMLElement) => {
    await until(() => el.querySelector(".cm-editor") !== null);
    return EditorView.findFromDOM(el.querySelector(".cm-editor") as HTMLElement)!;
  };
  const lintDelay = () => new Promise((r) => setTimeout(r, 1000));
  const edit = (view: EditorView, text: string) =>
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });

  it("keeps the form invalid while the JSON does not parse, and empty is absent", async () => {
    const { el, config, isValid } = mount(codeSchema({ codemirrorType: "json" }), {
      config: { initialValues: { c: '{"a": 1}' } },
      widgets: { code: codeWidget },
    });
    const view = await editorOf(el);
    expect(view.state.doc.toString()).toBe('{"a": 1}');
    edit(view, "{bad");
    await lintDelay();
    expect(config.formValues).toEqual({ c: "{bad" });
    expect(isValid.val).toBe(false);
    edit(view, "");
    await lintDelay();
    expect(config.formValues).toEqual({});
    expect(isValid.val).toBe(true);
  }, 10_000);

  it("reports a JavaScript lint error and accepts the injected globals", async () => {
    const { el, isValid } = mount(codeSchema({ codemirrorType: "javascript", globals: { ctx: "readonly" } }), {
      widgets: { code: codeWidget },
    });
    const view = await editorOf(el);
    edit(view, "ctx.log(1);\n");
    await lintDelay();
    expect(isValid.val).toBe(true);
    edit(view, "undefinedThing();\n");
    await lintDelay();
    expect(isValid.val).toBe(false);
    expect(el.textContent).toContain("undefinedThing");
  }, 10_000);

  it("is not editable when read-only", async () => {
    const { el } = mount(codeSchema({ readOnly: true }), { widgets: { code: codeWidget } });
    const view = await editorOf(el);
    expect(view.state.facet(EditorView.editable)).toBe(false);
  });

  it("switches to the dark theme when the page does", async () => {
    const { el } = mount(codeSchema({}), { widgets: { code: codeWidget } });
    const view = await editorOf(el);
    expect(view.state.facet(EditorView.darkTheme)).toBe(false);
    // happy-dom does not inherit color-scheme: set it on the editor's own container.
    (el.querySelector(".jsf-code") as HTMLElement).style.setProperty("color-scheme", "dark");
    document.documentElement.dataset.theme = "dark";
    await until(() => view.state.facet(EditorView.darkTheme));
    expect(view.state.facet(EditorView.darkTheme)).toBe(true);
    delete document.documentElement.dataset.theme;
  });
});

describe("built-in code widget", () => {
  const schema = (codemirrorType: string) => ({
    type: "object",
    properties: { c: { type: "string", title: "C", "x-jsf-presentation": { inputType: "code", codemirrorType } } },
  });

  it("is a monospace textarea that still rejects invalid JSON", async () => {
    const { el, config, isValid } = mount(schema("json"));
    const area = field(el, "c");
    expect(area.tagName).toBe("TEXTAREA");
    expect(area.className).toContain("jsf-code-textarea");
    type(area, "{bad");
    await settle();
    expect(isValid.val).toBe(false);
    expect(el.textContent).toContain("Invalid JSON");
    type(area, '{"ok": true}');
    expect(isValid.val).toBe(true);
    type(area, "");
    expect(config.formValues).toEqual({});
  });

  it("accepts anything for JavaScript", () => {
    const { el, isValid } = mount(schema("javascript"));
    type(field(el, "c"), "if (");
    expect(isValid.val).toBe(true);
  });
});

describe("date widget from vanjs-jsf/pikaday", () => {
  it("uses Pikaday only where the field asks for it", async () => {
    const { el } = mount({
      type: "object",
      properties: {
        native: { type: "string", format: "date", title: "Native" },
        picked: { type: "string", title: "Picked", "x-jsf-presentation": { inputType: "date", picker: "pikaday" } },
      },
    }, { widgets: { date: pikadayDateWidget } });
    expect(field(el, "native").type).toBe("date");
    expect(field(el, "picked").type).toBe("text");
    await until(() => el.querySelector(".pika-single") !== null);
    expect(el.querySelector(".pika-single")).not.toBeNull();
  });

  it("a pikaday field without the widget falls back to the native input", () => {
    const { el } = mount({
      type: "object",
      properties: { picked: { type: "string", title: "Picked", "x-jsf-presentation": { inputType: "date", picker: "pikaday" } } },
    });
    expect(field(el, "picked").type).toBe("date");
  });
});
