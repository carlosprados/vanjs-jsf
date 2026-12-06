import van from "vanjs-core";
import type { Widget, WidgetContext } from "../types.js";
import { resolve } from "../theme.js";
import { emptyToUndefined } from "../values.js";
import { compact, num, toText } from "../util.js";

const { input, textarea, output, div } = van.tags;

const target = (e: Event) => e.target as HTMLInputElement;

const textInput = (type: string, extra: (ctx: WidgetContext) => Record<string, unknown> = () => ({})): Widget =>
  (ctx) => [
    ctx.label(),
    ctx.description(),
    input(compact({
      ...ctx.attrs(),
      type,
      class: resolve(ctx.field.class, ctx.theme.input),
      value: toText(ctx.getValue()),
      maxLength: num(ctx.field.maxLength),
      ...extra(ctx),
      oninput: (e: Event) => ctx.setValue(emptyToUndefined(target(e).value)),
    })),
    ctx.errorMessage(),
  ];

const numberInput: Widget = (ctx) => {
  const f = ctx.field;
  return [
    ctx.label(),
    ctx.description(),
    input(compact({
      ...ctx.attrs(),
      type: "number",
      class: resolve(f.class, ctx.theme.input),
      value: toText(ctx.getValue()),
      min: num(f.minimum),
      max: num(f.maximum),
      step: f.step ?? (f.jsonType === "integer" ? 1 : "any"),
      oninput: (e: Event) => {
        const raw = target(e).value;
        ctx.setValue(raw === "" ? undefined : Number(raw));
      },
    })),
    ctx.errorMessage(),
  ];
};

/** A slider always shows a position, so the form starts with a value (see initialValue). */
const rangeInput: Widget = (ctx) => {
  const f = ctx.field;
  const current = van.state(toText(ctx.getValue()));
  return [
    ctx.label(),
    ctx.description(),
    div({ class: "jsf-range" },
      input(compact({
        ...ctx.attrs(),
        type: "range",
        class: resolve(f.class, ctx.theme.input),
        value: current.rawVal,
        min: num(f.minimum),
        max: num(f.maximum),
        step: f.step ?? (f.jsonType === "integer" ? 1 : "any"),
        oninput: (e: Event) => {
          current.val = target(e).value;
          ctx.setValue(Number(current.rawVal));
        },
      })),
      output({ for: ctx.id, class: ctx.theme.rangeOutput || "jsf-range-output" }, current),
    ),
    ctx.errorMessage(),
  ];
};

const textareaInput: Widget = (ctx) => [
  ctx.label(),
  ctx.description(),
  textarea(compact({
    ...ctx.attrs(),
    class: resolve(ctx.field.class, ctx.theme.textarea),
    rows: num(ctx.field.rows),
    cols: num(ctx.field.columns),
    maxLength: num(ctx.field.maxLength),
    value: toText(ctx.getValue()),
    oninput: (e: Event) => ctx.setValue(emptyToUndefined((e.target as HTMLTextAreaElement).value)),
  })),
  ctx.errorMessage(),
];

const hiddenInput: Widget = (ctx) =>
  input({ type: "hidden", id: ctx.id, name: ctx.path.join("."), value: toText(ctx.getValue()) });

export const basicWidgets: Record<string, Widget> = {
  text: textInput("text"),
  password: textInput("password", (ctx) => ({ autocomplete: ctx.field.autocomplete ?? "new-password" })),
  email: textInput("email", (ctx) => ({ autocomplete: ctx.field.autocomplete ?? "email" })),
  url: textInput("url"),
  tel: textInput("tel"),
  search: textInput("search"),
  color: textInput("color"),
  time: textInput("time"),
  "datetime-local": textInput("datetime-local"),
  month: textInput("month"),
  week: textInput("week"),
  number: numberInput,
  range: rangeInput,
  textarea: textareaInput,
  hidden: hiddenInput,
};
