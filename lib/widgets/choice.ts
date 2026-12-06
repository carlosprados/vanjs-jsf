import van from "vanjs-core";
import type { Option, Widget, WidgetContext } from "../types.js";
import { resolve } from "../theme.js";
import { compact, optionLookup } from "../util.js";

const { div, input, label, option, p, select, small, span } = van.tags;

/** readOnly has no effect on selects, radios or checkboxes: they are disabled instead. */
const isLocked = (ctx: WidgetContext) => Boolean(ctx.field.readOnly || ctx.field.disabled);

const requiredMark = (ctx: WidgetContext) =>
  ctx.field.required ? span({ class: ctx.theme.requiredIndicator || "" }, " *") : null;

/** Title of a group of controls (radios, checkboxes): a label element would point at only one of them. */
const groupTitle = (ctx: WidgetContext) =>
  div(
    { id: `${ctx.id}-label`, class: resolve(ctx.field.titleClass, ctx.theme.legend || ctx.theme.label) },
    ctx.field.label ?? "",
    requiredMark(ctx),
  );

const groupAria = (ctx: WidgetContext, role: string) => compact({
  role,
  "aria-labelledby": `${ctx.id}-label`,
  "aria-describedby": ctx.attrs()["aria-describedby"],
  "aria-required": ctx.field.required ? "true" : undefined,
  "aria-busy": () => (ctx.optionsStatus.val === "loading" ? "true" : "false"),
});

const optionDescription = (o: Option) =>
  o.description ? small({ class: "jsf-option-description" }, ` ${o.description}`) : null;

/** Says so when an option source failed; empty otherwise. */
const optionsNote = (ctx: WidgetContext) => () =>
  ctx.optionsStatus.val === "error"
    ? p({ class: "jsf-options-error", role: "status" }, ctx.texts.optionsError)
    : span();

/**
 * Controls are rebuilt when the options change (an option source loaded), never while the user
 * edits them: the value is read untracked, from the form.
 */
const selectWidget: Widget = (ctx) => {
  const placeholder = typeof ctx.field.placeholder === "string" ? ctx.field.placeholder : ctx.texts.selectPlaceholder;
  const control = () => {
    const opts = ctx.options.val;
    const loading = ctx.optionsStatus.val === "loading";
    const lookup = optionLookup(opts);
    const current = ctx.getValue();
    const el = select(
      compact({
        ...ctx.attrs(),
        placeholder: undefined,
        readOnly: undefined,
        disabled: isLocked(ctx) || loading || undefined,
        "aria-busy": loading ? "true" : undefined,
        class: resolve(ctx.field.class, ctx.theme.select),
        onchange: (e: Event) => ctx.setValue(lookup((e.target as HTMLSelectElement).value)),
      }),
      // Without an empty option the browser shows the first one as chosen while the value is unset.
      option(
        { class: ctx.theme.option || "", value: "", selected: current === undefined },
        loading ? ctx.texts.optionsLoading : placeholder,
      ),
      opts.map((o) =>
        option(compact({
          class: ctx.theme.option || "",
          value: String(o.value),
          selected: current !== undefined && String(o.value) === String(current),
          disabled: o.disabled || undefined,
          title: o.description,
        }), o.label),
      ),
    ) as HTMLSelectElement;
    // `selected` on a detached option is not honoured everywhere; set the value once mounted in the select.
    el.value = current === undefined ? "" : String(current);
    return el;
  };
  return [ctx.label(), ctx.description(), control, optionsNote(ctx), ctx.errorMessage()];
};

const radioWidget: Widget = (ctx) => {
  const group = () => {
    const opts = ctx.options.val;
    const loading = ctx.optionsStatus.val === "loading";
    const current = ctx.getValue();
    return div(
      { ...groupAria(ctx, "radiogroup"), class: ctx.theme.radioGroup || "" },
      loading ? small({ class: "jsf-options-loading" }, ctx.texts.optionsLoading) : null,
      opts.map((o, i) =>
        label(
          { class: ctx.theme.radioLabel || "" },
          input(compact({
            type: "radio",
            id: i === 0 ? ctx.id : `${ctx.id}-${i}`,
            name: ctx.path.join("."),
            class: resolve(ctx.field.class, ctx.theme.radioInput),
            value: String(o.value),
            checked: current !== undefined && String(o.value) === String(current),
            disabled: isLocked(ctx) || o.disabled || undefined,
            "aria-invalid": () => (ctx.error.val ? "true" : "false"),
            onchange: () => ctx.setValue(o.value),
          })),
          o.label,
          optionDescription(o),
        ),
      ),
    );
  };
  return [groupTitle(ctx), ctx.description(), group, optionsNote(ctx), ctx.errorMessage()];
};

/**
 * A single checkbox. A boolean field stores true/false; a checkbox over a `const` stores that
 * value when checked and nothing when not. `variant: "switch"` renders it as a toggle.
 */
const checkboxWidget: Widget = (ctx) => {
  const f = ctx.field;
  const isBoolean = f.jsonType === "boolean" || f.checkboxValue === true || f.checkboxValue === undefined;
  const onValue = isBoolean ? true : f.checkboxValue;
  const isSwitch = f.variant === "switch";
  const inputClass = [resolve(f.class, ctx.theme.checkboxInput), isSwitch ? "jsf-switch" : ""]
    .filter(Boolean).join(" ");
  return [
    label(
      { class: resolve(f.titleClass, ctx.theme.checkboxLabel || "jsf-checkbox-label") },
      input(compact({
        ...ctx.attrs(),
        placeholder: undefined,
        readOnly: undefined,
        disabled: isLocked(ctx) || undefined,
        type: "checkbox",
        role: isSwitch ? "switch" : undefined,
        class: inputClass,
        checked: ctx.getValue() === onValue,
        onchange: (e: Event) => {
          const checked = (e.target as HTMLInputElement).checked;
          ctx.setValue(checked ? onValue : isBoolean ? false : undefined);
        },
      })),
      span(f.label ?? ""),
      requiredMark(ctx),
    ),
    ctx.description(),
    ctx.errorMessage(),
  ];
};

/** An array whose items come from a list: one checkbox per option, the value is the chosen values in option order. */
const multiselectWidget: Widget = (ctx) => {
  const group = () => {
    const opts = ctx.options.val;
    const loading = ctx.optionsStatus.val === "loading";
    const current = ctx.getValue();
    const chosen = new Set((Array.isArray(current) ? current : []).map(String));
    const emit = () => ctx.setValue(opts.filter((o) => chosen.has(String(o.value))).map((o) => o.value));
    return div(
      { ...groupAria(ctx, "group"), class: ctx.theme.checkboxGroup || "jsf-checkbox-group" },
      loading ? small({ class: "jsf-options-loading" }, ctx.texts.optionsLoading) : null,
      opts.map((o, i) =>
        label(
          { class: ctx.theme.checkboxLabel || "jsf-checkbox-label" },
          input(compact({
            type: "checkbox",
            id: i === 0 ? ctx.id : `${ctx.id}-${i}`,
            name: ctx.path.join("."),
            class: resolve(ctx.field.class, ctx.theme.checkboxInput),
            value: String(o.value),
            checked: chosen.has(String(o.value)),
            disabled: isLocked(ctx) || o.disabled || undefined,
            onchange: (e: Event) => {
              const key = String(o.value);
              if ((e.target as HTMLInputElement).checked) chosen.add(key);
              else chosen.delete(key);
              emit();
            },
          })),
          span(o.label),
          optionDescription(o),
        ),
      ),
    );
  };
  return [groupTitle(ctx), ctx.description(), group, optionsNote(ctx), ctx.errorMessage()];
};

export const choiceWidgets: Record<string, Widget> = {
  select: selectWidget,
  radio: radioWidget,
  checkbox: checkboxWidget,
  multiselect: multiselectWidget,
};
