import van from "vanjs-core";
import type { Widget } from "../types.js";
import { resolve } from "../theme.js";
import { basicWidgets } from "./basic.js";
import { choiceWidgets } from "./choice.js";
import { dateWidget } from "./date.js";
import { codeTextareaWidget } from "./code.js";
import { fileWidget } from "./file.js";
import { arrayWidget, groupArrayWidget } from "./array.js";

const { details, fieldset, legend, summary } = van.tags;

/**
 * A nested object. With `x-jsf-presentation.collapsible` it is a <details> that the user opens
 * and closes (`collapsed: true` starts it closed); a submit opens it if a field inside fails.
 */
const fieldsetWidget: Widget = (ctx) => {
  const titleClass = resolve(ctx.field.titleClass, ctx.theme.legend || ctx.theme.label);
  const body = () => [ctx.description(), ...ctx.renderChildren(), ctx.errorMessage()];
  if (!ctx.field.collapsible) {
    return fieldset({ class: ctx.theme.fieldset || "" }, legend({ class: titleClass }, ctx.field.label ?? ""), ...body());
  }
  return details(
    {
      class: ["jsf-collapsible", ctx.theme.fieldset].filter(Boolean).join(" "),
      open: () => ctx.expanded.val,
      ontoggle: (e: Event) => { ctx.expanded.val = (e.target as HTMLDetailsElement).open; },
    },
    summary({ id: `${ctx.id}-label`, class: titleClass }, ctx.field.label ?? ""),
    ...body(),
  );
};

/** Built-in widgets, keyed by input type. A `widgets` entry passed to `jsform()` overrides any of them. */
export const builtinWidgets: Record<string, Widget> = {
  ...basicWidgets,
  ...choiceWidgets,
  date: dateWidget,
  code: codeTextareaWidget,
  file: fileWidget,
  fieldset: fieldsetWidget,
  array: arrayWidget,
  "group-array": groupArrayWidget,
};
