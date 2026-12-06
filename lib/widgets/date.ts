import van from "vanjs-core";
import type { Widget, WidgetContext } from "../types.js";
import { resolve } from "../theme.js";
import { emptyToUndefined } from "../values.js";
import { compact, toText } from "../util.js";

const { input } = van.tags;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Pikaday is loaded only when a field asks for it (`picker: "pikaday"`). Its stylesheet is the
 * host's to include (`import "pikaday/css/pikaday.css"`): loading it from a CDN at runtime
 * breaks under a strict CSP and depends on a third party being up.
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

/** Native `<input type="date">` by default; the value is always `YYYY-MM-DD`. */
export const dateWidget: Widget = (ctx) => {
  const usePikaday = ctx.field.picker === "pikaday";
  const el = input(compact({
    ...ctx.attrs(),
    type: usePikaday ? "text" : "date",
    class: resolve(ctx.field.class, ctx.theme.input),
    value: toText(ctx.getValue()),
    min: usePikaday ? undefined : ctx.field.minDate,
    max: usePikaday ? undefined : ctx.field.maxDate,
    onchange: (e: Event) => ctx.setValue(emptyToUndefined((e.target as HTMLInputElement).value)),
  })) as HTMLInputElement;
  if (usePikaday) queueMicrotask(() => void mountPikaday(ctx, el));
  return [ctx.label(), ctx.description(), el, ctx.errorMessage()];
};
