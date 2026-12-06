import van from "vanjs-core";
import type { Widget } from "../types.js";
import { resolve } from "../theme.js";
import { emptyToUndefined } from "../values.js";
import { compact, toText } from "../util.js";

const { input } = van.tags;

/**
 * Native `<input type="date">`; the value is always `YYYY-MM-DD`. For `picker: "pikaday"`,
 * register the widget from `vanjs-jsf/pikaday`.
 */
export const dateWidget: Widget = (ctx) => [
  ctx.label(),
  ctx.description(),
  input(compact({
    ...ctx.attrs(),
    type: "date",
    class: resolve(ctx.field.class, ctx.theme.input),
    value: toText(ctx.getValue()),
    min: ctx.field.minDate,
    max: ctx.field.maxDate,
    onchange: (e: Event) => ctx.setValue(emptyToUndefined((e.target as HTMLInputElement).value)),
  })),
  ctx.errorMessage(),
];
