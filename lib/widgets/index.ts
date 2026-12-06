import van from "vanjs-core";
import type { Widget } from "../types.js";
import { resolve } from "../theme.js";
import { basicWidgets } from "./basic.js";
import { choiceWidgets } from "./choice.js";
import { dateWidget } from "./date.js";
import { codeWidget } from "./code.js";
import { fileWidget } from "./file.js";
import { arrayWidget, groupArrayWidget } from "./array.js";

const { fieldset, legend } = van.tags;

const fieldsetWidget: Widget = (ctx) =>
  fieldset(
    { class: ctx.theme.fieldset || "" },
    legend({ class: resolve(ctx.field.titleClass, ctx.theme.legend || ctx.theme.label) }, ctx.field.label ?? ""),
    ctx.description(),
    ...ctx.renderChildren(),
    ctx.errorMessage(),
  );

/** Built-in widgets, keyed by input type. A `widgets` entry passed to `jsform()` overrides any of them. */
export const builtinWidgets: Record<string, Widget> = {
  ...basicWidgets,
  ...choiceWidgets,
  date: dateWidget,
  code: codeWidget,
  file: fileWidget,
  fieldset: fieldsetWidget,
  array: arrayWidget,
  "group-array": groupArrayWidget,
};
