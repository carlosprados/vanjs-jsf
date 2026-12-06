import van from "vanjs-core";
import type { Widget, WidgetContext } from "../types.js";
import { resolve } from "../theme.js";
import { compact, template, toText } from "../util.js";

const { textarea } = van.tags;

/**
 * Built-in `code` widget: a monospace textarea, so a form with a `code` field works without
 * CodeMirror. A `codemirrorType: "json"` field still has to parse. For the full editor,
 * register `codeWidget` from `vanjs-jsf/code`.
 */
export const codeTextareaWidget: Widget = (ctx) => [ctx.label(), ctx.description(), codeTextarea(ctx), ctx.errorMessage()];

/** The textarea alone: also what `vanjs-jsf/code` falls back to when CodeMirror is missing. */
export const codeTextarea = (ctx: WidgetContext): HTMLTextAreaElement => {
  const isJson = ctx.field.codemirrorType === "json";
  const check = (text: string) => {
    if (!isJson || !text.trim()) return ctx.setWidgetError("");
    try {
      JSON.parse(text);
      ctx.setWidgetError("");
    } catch (error) {
      ctx.setWidgetError(template(ctx.texts.invalidJson, { message: (error as Error).message }));
    }
  };
  const initial = toText(ctx.getValue());
  if (initial) queueMicrotask(() => check(initial));
  return textarea(compact({
      ...ctx.attrs(),
      class: ["jsf-code-textarea", resolve(ctx.field.class, ctx.theme.textarea)].filter(Boolean).join(" "),
      rows: typeof ctx.field.rows === "number" ? ctx.field.rows : 8,
      spellcheck: "false",
      autocapitalize: "off",
      value: initial,
      oninput: (e: Event) => {
        const text = (e.target as HTMLTextAreaElement).value;
        ctx.setValue(text || undefined);
        check(text);
      },
    })) as HTMLTextAreaElement;
};
