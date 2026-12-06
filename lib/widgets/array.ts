import van, { ChildDom } from "vanjs-core";
import type { JsfField, Widget, WidgetContext } from "../types.js";
import { resolve } from "../theme.js";
import { schemaOf } from "../util.js";

const { button, div, fieldset, input, span } = van.tags;

type ItemSchema = { type?: string };

export const arrayBounds = (field: JsfField): { min: number; max: number } => {
  const schema = schemaOf(field);
  const pick = (k: "minItems" | "maxItems") =>
    typeof field[k] === "number" ? (field[k] as number) : typeof schema[k] === "number" ? (schema[k] as number) : undefined;
  return { min: pick("minItems") ?? 0, max: pick("maxItems") ?? Infinity };
};

export const itemTypeOf = (field: JsfField): string => {
  const items = (field.items ?? schemaOf(field).items ?? {}) as ItemSchema;
  return items.type ?? "string";
};

/** Value of a new scalar item. */
export const blankItem = (itemType: string): unknown =>
  itemType === "number" || itemType === "integer" ? 0 : itemType === "boolean" ? false : "";

/** Templates of a group-array item, fresh objects on every call. */
export const itemTemplates = (field: JsfField): JsfField[] =>
  typeof field.fields === "function" ? field.fields() : field.fields ?? [];

/** A new group-array item, with the defaults its sub-fields declare. */
export const blankGroupItem = (field: JsfField): Record<string, unknown> =>
  Object.fromEntries(itemTemplates(field).filter((t) => t.default !== undefined).map((t) => [t.name, t.default]));

const groupTitle = (ctx: WidgetContext) =>
  div(
    { id: `${ctx.id}-label`, class: resolve(ctx.field.titleClass, ctx.theme.legend || ctx.theme.label) },
    ctx.field.label ?? "",
    ctx.field.required ? span({ class: ctx.theme.requiredIndicator || "" }, " *") : null,
  );

const currentItems = (ctx: WidgetContext): unknown[] => {
  const v = ctx.getValue();
  return Array.isArray(v) ? v : [];
};

const addLabel = (ctx: WidgetContext) =>
  typeof ctx.field.addFieldText === "string" ? ctx.field.addFieldText : ctx.texts.add;

/**
 * Shared shell of both list widgets. Rows re-render only when an item is added or removed,
 * never while typing, so an input keeps its focus. `rows` receives `bump` to re-render after
 * a removal.
 */
function listWidget(ctx: WidgetContext, rows: (bump: () => void) => Element[], blank: () => unknown): ChildDom[] {
  const { max } = arrayBounds(ctx.field);
  const version = van.state(0);
  const bump = () => { version.val++; };
  const add = () => {
    const items = currentItems(ctx);
    if (items.length >= max) return;
    ctx.setValue([...items, blank()]);
    bump();
  };
  return [
    groupTitle(ctx),
    ctx.description(),
    () => {
      void version.val;
      return div(
        { class: ctx.theme.arrayItems || "jsf-array-items", role: "group", "aria-labelledby": `${ctx.id}-label` },
        rows(bump),
      );
    },
    button({
      type: "button",
      class: ctx.theme.arrayAddButton || "jsf-array-add",
      disabled: () => { void version.val; return isLocked(ctx) || currentItems(ctx).length >= max; },
      onclick: add,
    }, addLabel(ctx)),
    ctx.errorMessage(),
  ];
}

/** Rows of a scalar list have no label of their own: "Ports 2". */
const itemLabel = (ctx: WidgetContext, index: number) => `${ctx.field.label ?? ctx.name} ${index + 1}`;

const isLocked = (ctx: WidgetContext) => Boolean(ctx.field.readOnly || ctx.field.disabled);

const removeButton = (ctx: WidgetContext, index: number, bump: () => void) => button({
  type: "button",
  class: ctx.theme.arrayRemoveButton || "jsf-array-remove",
  disabled: isLocked(ctx) || currentItems(ctx).length <= arrayBounds(ctx.field).min,
  "aria-label": `${ctx.texts.remove} ${index + 1}`,
  onclick: () => {
    const next = currentItems(ctx).slice();
    next.splice(index, 1);
    ctx.setValue(next);
    bump();
  },
}, ctx.texts.remove);

/** Repeatable list of scalars (string, number, integer, boolean); the value is a real array. */
export const arrayWidget: Widget = (ctx) => {
  const itemType = itemTypeOf(ctx.field);
  const isNumeric = itemType === "number" || itemType === "integer";
  const isBoolean = itemType === "boolean";
  const itemClass = resolve(ctx.field.class, ctx.theme.input);

  const update = (i: number, v: unknown) => {
    const next = currentItems(ctx).slice();
    next[i] = v;
    ctx.setValue(next);
  };

  const rowInput = (i: number, v: unknown): Element => isBoolean
    ? input({
      type: "checkbox",
      id: `${ctx.id}-${i}`,
      name: `${ctx.path.join(".")}.${i}`,
      "aria-label": itemLabel(ctx, i),
      class: itemClass,
      checked: Boolean(v),
      disabled: isLocked(ctx),
      onchange: (e: Event) => update(i, (e.target as HTMLInputElement).checked),
    })
    : input({
      type: isNumeric ? "number" : "text",
      id: `${ctx.id}-${i}`,
      name: `${ctx.path.join(".")}.${i}`,
      "aria-label": itemLabel(ctx, i),
      class: itemClass,
      value: v === undefined || v === null ? "" : String(v),
      readOnly: isLocked(ctx),
      oninput: (e: Event) => {
        const raw = (e.target as HTMLInputElement).value;
        update(i, isNumeric ? (raw === "" ? "" : Number(raw)) : raw);
      },
    });

  return listWidget(
    ctx,
    (bump) => currentItems(ctx).map((v, i) =>
      div({ class: ctx.theme.arrayRow || "jsf-array-row" }, rowInput(i, v), removeButton(ctx, i, bump))),
    () => blankItem(itemType),
  );
};

/** Repeatable list of objects: each item renders its sub-fields as a fieldset. */
export const groupArrayWidget: Widget = (ctx) => listWidget(
  ctx,
  (bump) => ctx.renderItems().map((nodes, i) =>
    fieldset({ class: ctx.theme.arrayGroupItem || "jsf-array-group-item" }, ...nodes, removeButton(ctx, i, bump))),
  () => blankGroupItem(ctx.field),
);
