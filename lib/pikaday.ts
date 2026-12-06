/**
 * `vanjs-jsf/pikaday`: a `date` widget that uses Pikaday (an optional peer dependency) for
 * fields with `x-jsf-presentation.picker: "pikaday"`, and the native input for the rest:
 *
 *   import { dateWidget } from "vanjs-jsf/pikaday";
 *   import "pikaday/css/pikaday.css";
 *   jsform({ schema, widgets: { date: dateWidget } });
 */
import van from "vanjs-core";
import type { Widget, WidgetContext } from "./types.js";
import { resolve } from "./theme.js";
import { emptyToUndefined } from "./values.js";
import { compact, toText } from "./util.js";
import { dateWidget as nativeDateWidget } from "./widgets/date.js";

const { input } = van.tags;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Pikaday loads when a field asks for it. Its stylesheet is the host's to include: loading it
 * from a CDN at runtime breaks under a strict CSP and depends on a third party being up.
 */
async function mountPikaday(ctx: WidgetContext, field: HTMLInputElement): Promise<void> {
  const Pikaday = (await import("pikaday")).default;
  new Pikaday({
    field,
    container: field.parentElement ?? undefined,
    firstDay: 1,
    minDate: ctx.field.minDate ? new Date(String(ctx.field.minDate)) : undefined,
    maxDate: ctx.field.maxDate ? new Date(String(ctx.field.maxDate)) : undefined,
    toString: (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    parse: (s: string) => {
      const [y, m, d] = s.split("-").map((p) => parseInt(p, 10));
      return new Date(y, m - 1, d);
    },
  });
}

export const dateWidget: Widget = (ctx) => {
  if (ctx.field.picker !== "pikaday") return nativeDateWidget(ctx);
  const el = input(compact({
    ...ctx.attrs(),
    type: "text",
    class: resolve(ctx.field.class, ctx.theme.input),
    value: toText(ctx.getValue()),
    onchange: (e: Event) => ctx.setValue(emptyToUndefined((e.target as HTMLInputElement).value)),
  })) as HTMLInputElement;
  queueMicrotask(() => void mountPikaday(ctx, el));
  return [ctx.label(), ctx.description(), el, ctx.errorMessage()];
};
