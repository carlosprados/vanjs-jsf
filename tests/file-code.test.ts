import { describe, expect, it, vi } from "vitest";
import { EditorView } from "codemirror";
import type { JsfConfig } from "../lib/index";
import { choose, mount, settle } from "./helpers";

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

describe("code widget", () => {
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
    const { el, isValid } = mount(codeSchema({ codemirrorType: "javascript", globals: { ctx: "readonly" } }));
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
    const { el } = mount(codeSchema({ readOnly: true }));
    const view = await editorOf(el);
    expect(view.state.facet(EditorView.editable)).toBe(false);
  });
});
