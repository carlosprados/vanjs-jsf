import van, { ChildDom, State } from "vanjs-core";
import { createHeadlessForm } from "@remoteoss/json-schema-form";
import type { CreateHeadlessFormOptions, FormResult } from "@remoteoss/json-schema-form";

import { VanJsfField, FieldHost, type AsyncCheck } from "./VanJsfField.js";
import type {
  JsfField, JsfFormElement, JsfFormHandle, JsfOptionSources, JsfValidators, JsfWidgets, OptionSource, Widget,
} from "./types.js";
import { JsfTheme, JsfLayout, JsfTexts, defaultTexts } from "./theme.js";
import { builtinWidgets } from "./widgets/index.js";
import { arrayBounds, blankGroupItem, blankItem, itemTypeOf } from "./widgets/array.js";
import { clone, deepEqual, getIn, setIn } from "./values.js";
import { lookupByPath } from "./util.js";
import { withErrorMessages, type JsfErrorMessages } from "./messages.js";

type HeadlessSchema = Parameters<typeof createHeadlessForm>[0];
type HeadlessValues = Parameters<FormResult["handleValidation"]>[0];

/** createHeadlessForm, turning whatever json-schema-form throws into an error that names us. */
function headlessForm(schema: object, options: CreateHeadlessFormOptions): FormResult {
  let result: FormResult;
  try {
    result = createHeadlessForm(schema as HeadlessSchema, options);
  } catch (error) {
    throw new Error(`vanjs-jsf: json-schema-form rejected the schema: ${(error as Error).message}`, { cause: error });
  }
  if (result.isError) {
    throw new Error(`vanjs-jsf: json-schema-form rejected the schema: ${result.error}`);
  }
  return result;
}

const { form } = van.tags;

const FILE_META = ["fileName", "fileSize", "fileType"];

/** Validations per change at most while the set of hidden fields keeps changing. */
const MAX_PASSES = 4;

/** Wait after the last change before running an async validator again. */
const ASYNC_DELAY_MS = 300;

const isThenable = (v: unknown): v is PromiseLike<unknown> =>
  typeof v === "object" && v !== null && typeof (v as { then?: unknown }).then === "function";

const asMessage = (v: unknown): string => (typeof v === "string" ? v : "");

let formSeq = 0;

/** The config object shared with the caller: `formValues` is reassigned on every change. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JsfConfig = Record<string, any> & {
  initialValues?: Record<string, unknown>;
  formValues?: Record<string, unknown>;
};

export interface JsformAttributes {
  schema: object;
  config?: JsfConfig;
  /** Set to the form's validity after every change, and once when the form is built. */
  isValid?: State<boolean>;
  /** Set to whether the values differ from the initial ones (see `jsf.markPristine()`). */
  isDirty?: State<boolean>;
  /** Extra checks, keyed by dotted path, path with `*` for list indexes, or field name. */
  validators?: JsfValidators;
  /** Option loaders, keyed by `x-jsf-presentation.optionsSource`, or like `validators`. */
  optionSources?: JsfOptionSources;
  /** Messages per JSON Schema keyword for the whole form, e.g. `errorMessagesEs`. */
  errorMessages?: JsfErrorMessages;
  theme?: JsfTheme;
  layout?: JsfLayout;
  /** Extra or replacement widgets, keyed by input type or by `x-jsf-presentation.widget`. */
  widgets?: JsfWidgets;
  texts?: Partial<JsfTexts>;
  /** Prefix of every DOM id in the form. Defaults to a per-form unique value. */
  idPrefix?: string;
  onsubmit?: (e: SubmitEvent) => void;
  onchange?: (form: VanJsfForm, e: Event) => void;
  [attribute: string]: unknown;
}

interface FormOptions {
  isValid?: State<boolean>;
  isDirty?: State<boolean>;
  validators: JsfValidators;
  optionSources: JsfOptionSources;
  errorMessages?: JsfErrorMessages;
  theme: JsfTheme;
  layout: JsfLayout;
  widgets: JsfWidgets;
  texts: JsfTexts;
  idPrefix: string;
}

export class VanJsfForm implements FieldHost {
  readonly headlessForm: FormResult;
  readonly config: JsfConfig;
  readonly theme: JsfTheme;
  readonly texts: JsfTexts;
  readonly idPrefix: string;
  private readonly layout: JsfLayout;
  private readonly widgets: JsfWidgets;
  private readonly isValid?: State<boolean>;
  private readonly isDirtyState?: State<boolean>;
  private readonly validators: JsfValidators;
  private readonly optionSources: JsfOptionSources;
  private readonly missingSources = new Set<string>();
  private readonly initialValues: Record<string, unknown>;
  /** Baseline of isDirty: the visible values after the last load or markPristine(). */
  private pristine: Record<string, unknown> | undefined;
  /** All values, hidden fields included: json-schema-form evaluates conditions on them. */
  private values: Record<string, unknown> = {};
  fields: VanJsfField[] = [];
  private nodes: Element[] = [];
  private submitted = false;
  /** One headless form per group-array, over its item schema: gives each item its own visibility. */
  private itemForms = new Map<string, FormResult | null>();

  constructor(schema: object, config: JsfConfig, opts: FormOptions) {
    this.config = config;
    this.theme = opts.theme;
    this.texts = opts.texts;
    this.layout = opts.layout;
    this.widgets = opts.widgets;
    this.idPrefix = opts.idPrefix;
    this.isValid = opts.isValid;
    this.isDirtyState = opts.isDirty;
    this.validators = opts.validators;
    this.optionSources = opts.optionSources;
    this.initialValues = clone(config.initialValues ?? {});
    const effective = opts.errorMessages ? withErrorMessages(schema, opts.errorMessages) : schema;
    this.headlessForm = headlessForm(effective, {
      // Infer the input type from the schema (boolean → checkbox, format email → email...)
      // unless the caller asks json-schema-form to insist on x-jsf-presentation.inputType.
      strictInputType: false,
      ...config,
      initialValues: clone(this.initialValues) as HeadlessValues,
    });
    this.load(this.initialValues);
  }

  /** Values of the visible fields, nested as the schema is. */
  get formValues(): Record<string, unknown> {
    return this.getValues();
  }

  // --- FieldHost -----------------------------------------------------------

  layoutClass(field: VanJsfField): string {
    return lookupByPath(this.layout, field.path) || "";
  }

  optionSource(field: VanJsfField): OptionSource | undefined {
    const named = field.def.optionsSource;
    if (typeof named !== "string") return lookupByPath(this.optionSources, field.path);
    if (Object.hasOwn(this.optionSources, named)) return this.optionSources[named];
    if (!this.missingSources.has(named)) {
      this.missingSources.add(named);
      // eslint-disable-next-line no-console -- a schema naming a source the page lacks is a config bug
      console.warn(`vanjs-jsf: field "${field.path.join(".")}" asks for the option source "${named}", which the form was not given`);
    }
    return undefined;
  }

  widget(key: string): Widget | undefined {
    return this.widgets[key] ?? builtinWidgets[key];
  }

  getValue(path: readonly string[]): unknown {
    return getIn(this.values, path);
  }

  setValue(field: VanJsfField, value: unknown): void {
    setIn(this.values, field.path, value);
    this.refresh();
  }

  setMeta(field: VanJsfField, key: string, value: unknown): void {
    setIn(this.values, [...field.path.slice(0, -1), `${field.name}__${key}`], value);
  }

  buildFields(defs: JsfField[], parentPath: string[]): VanJsfField[] {
    return defs.map((def) => {
      const field = new VanJsfField(def, [...parentPath, def.name], this);
      if (def.inputType === "fieldset" && Array.isArray(def.fields)) {
        field.children = this.buildFields(def.fields, field.path);
      }
      return field;
    });
  }

  /**
   * Validates the current values and pushes the outcome to every field (visibility, error) and
   * to the caller (`isValid`, `config.formValues`). Reads no reactive state, so it is safe to
   * call from inside a VanJS binding.
   */
  refresh(): boolean {
    // What a hidden field holds stays in `values`, so it comes back if the field is shown again,
    // but it is not validated: json-schema-form rejects a value under a `false` schema ("Not
    // allowed"). Visibility is itself an outcome of validation, so validate again until the set
    // of hidden fields stops changing.
    let formErrors: unknown;
    let hidden = this.hiddenSignature();
    let previous = hidden;
    let settled = false;
    for (let pass = 0; pass < MAX_PASSES && !settled; pass++) {
      ({ formErrors } = this.headlessForm.handleValidation(this.getValues() as HeadlessValues));
      this.rebind();
      this.updateItemVisibility();
      const now = this.hiddenSignature();
      settled = now === hidden;
      previous = hidden;
      hidden = now;
    }
    if (!settled) warnUnsettled(previous, hidden);
    const values = this.getValues();
    let valid = !formErrors;
    const failing: string[][] = [];
    const collapsible: VanJsfField[] = [];
    this.visit((field, shown) => {
      field.visible.val = field.selfVisible;
      const err = getIn(formErrors, field.path);
      let pending = false;
      if (typeof err === "string") field.validationError = err;
      else if (!shown) field.validationError = "";
      else ({ message: field.validationError, pending } = this.customError(field, values));
      if (shown && (field.validationError || field.widgetError)) failing.push(field.path);
      if (shown && (field.validationError || field.widgetError || pending)) valid = false;
      field.showError(this.submitted);
      if (shown) {
        field.syncOptions();
        if (field.def.collapsible) collapsible.push(field);
      }
    });
    // A submit must not leave an error out of sight inside a closed fieldset.
    if (this.submitted) {
      for (const f of collapsible) {
        if (failing.some((p) => f.path.every((k, i) => p[i] === k))) f.expanded.val = true;
      }
    }
    if (this.isValid) this.isValid.val = valid;
    if (this.isDirtyState && this.pristine) this.isDirtyState.val = !deepEqual(values, this.pristine);
    this.config.formValues = values;
    return valid;
  }

  /**
   * Runs the field's validator. A synchronous one runs on every refresh, so it may compare with
   * other fields. One that returned a promise is cached per value: it runs again, after
   * ASYNC_DELAY_MS, only when its own value changes, and the field is invalid while it runs.
   */
  private customError(field: VanJsfField, values: Record<string, unknown>): { message: string; pending: boolean } {
    const validator = lookupByPath(this.validators, field.path);
    if (!validator) return { message: "", pending: false };
    const value = getIn(values, field.path);
    const key = JSON.stringify(value) ?? "";
    const previous = field.asyncCheck;
    if (previous?.key === key) return { message: previous.error, pending: previous.pending };
    if (previous) {
      clearTimeout(previous.timer);
      previous.abort.abort();
      previous.finish();
    }
    const check = newCheck(key);
    const run = () => validator(value, { path: field.path, values, signal: check.abort.signal });
    if (field.asyncValidator) {
      field.asyncCheck = check;
      check.timer = setTimeout(() => this.track(field, check, run()), ASYNC_DELAY_MS);
      return { message: "", pending: true };
    }
    const result = run();
    if (!isThenable(result)) return { message: asMessage(result), pending: false };
    field.asyncValidator = true;
    field.asyncCheck = check;
    this.track(field, check, result);
    return { message: "", pending: true };
  }

  private track(field: VanJsfField, check: AsyncCheck, result: unknown): void {
    const settle = (error: string) => {
      if (field.asyncCheck !== check) return;
      check.pending = false;
      check.error = error;
      check.finish();
      this.refresh();
    };
    Promise.resolve(result).then((m) => settle(asMessage(m)), () => settle(this.texts.validationFailed));
  }

  async validateAsync(): Promise<boolean> {
    for (;;) {
      const valid = this.submit();
      const pending: Promise<void>[] = [];
      this.visit((f, shown) => {
        if (shown && f.asyncCheck?.pending) pending.push(f.asyncCheck.done);
      });
      if (!pending.length) return valid;
      await Promise.all(pending);
    }
  }

  isDirty(): boolean {
    return !deepEqual(this.getValues(), this.pristine ?? {});
  }

  markPristine(): void {
    this.pristine = this.getValues();
    if (this.isDirtyState) this.isDirtyState.val = false;
  }

  // --- values --------------------------------------------------------------

  getValues(): Record<string, unknown> {
    const out = clone(this.values);
    this.visit((field, shown) => {
      if (shown) return;
      setIn(out, field.path, undefined);
      if (field.inputType === "file") {
        for (const key of FILE_META) setIn(out, [...field.path.slice(0, -1), `${field.name}__${key}`], undefined);
      }
    });
    return out;
  }

  private hiddenSignature(): string {
    const hidden: string[] = [];
    this.visit((field, shown) => { if (!shown) hidden.push(field.path.join(".")); });
    return hidden.join("|");
  }

  /**
   * json-schema-form keeps top-level field objects across validations but replaces nested ones:
   * point every nested field at the current object, which carries the current visibility.
   */
  private rebind(): void {
    const sync = (fields: VanJsfField[], defs: unknown) => {
      if (!Array.isArray(defs)) return;
      for (const f of fields) {
        const current = (defs as JsfField[]).find((d) => d.name === f.name);
        if (current) f.def = current;
        if (f.children.length) sync(f.children, f.def.fields);
      }
    };
    sync(this.fields, this.headlessForm.fields);
  }

  /** Conditions inside a group-array's item schema, evaluated per item. */
  private updateItemVisibility(): void {
    this.visit((field) => {
      if (field.widgetKey !== "group-array" || !field.items.length) return;
      const form = this.itemForm(field);
      if (!form) return;
      const items = getIn(this.values, field.path);
      field.items.forEach((subFields, i) => {
        const value = Array.isArray(items) && items[i] && typeof items[i] === "object" ? items[i] : {};
        form.handleValidation(value as HeadlessValues);
        for (const sub of subFields) {
          const current = (form.fields as unknown as JsfField[]).find((d) => d.name === sub.name);
          sub.itemVisible = current?.isVisible;
        }
      });
    });
  }

  private itemForm(field: VanJsfField): FormResult | null {
    const key = field.path.join(".");
    if (!this.itemForms.has(key)) {
      const items = field.def.items as Record<string, unknown> | undefined;
      this.itemForms.set(key, items && typeof items === "object" && items.properties
        ? headlessForm({ ...items, type: "object" }, { strictInputType: false })
        : null);
    }
    return this.itemForms.get(key) ?? null;
  }

  /** Calls `fn` on every field with whether it and all its ancestors are visible. */
  private visit(fn: (field: VanJsfField, shown: boolean) => void): void {
    const walk = (fields: VanJsfField[], parentShown: boolean) => {
      for (const f of fields) {
        const shown = parentShown && f.selfVisible;
        fn(f, shown);
        walk(f.children, shown);
        for (const item of f.items) walk(item, shown);
      }
    };
    walk(this.fields, true);
  }

  private load(initial: Record<string, unknown>): void {
    this.values = {};
    this.submitted = false;
    this.itemForms.clear();
    this.fields = this.buildFields(this.headlessForm.fields as unknown as JsfField[], []);
    this.initValues(this.fields, initial);
    this.refresh();
    this.markPristine();
  }

  private initValues(fields: VanJsfField[], initial: Record<string, unknown>): void {
    for (const f of fields) {
      if (f.inputType === "fieldset") {
        this.initValues(f.children, initial);
        continue;
      }
      const v = this.initialValueOf(f, initial);
      if (v !== undefined) setIn(this.values, f.path, v);
    }
  }

  /**
   * Initial value of a field: `initialValues` (nested, or by dotted path), else the schema
   * default. Falsy values (0, false, "") are kept. Controls that always display a value
   * (checkbox, slider, colour) start with the value they display.
   */
  private initialValueOf(f: VanJsfField, initial: Record<string, unknown>): unknown {
    const d = f.def;
    let v = getIn(initial, f.path);
    if (v === undefined || v === null) v = initial[f.path.join(".")];
    if (v === undefined || v === null) v = d.default;
    const key = f.widgetKey;
    if (key === "array" || key === "group-array" || key === "multiselect") {
      const items = Array.isArray(v) ? clone(v) : [];
      if (key !== "multiselect") {
        const { min } = arrayBounds(d);
        while (items.length < min) items.push(key === "array" ? blankItem(itemTypeOf(d)) : blankGroupItem(d));
      }
      return items;
    }
    if (v !== undefined && v !== null) return v;
    if (key === "checkbox" && d.jsonType === "boolean") return false;
    if (key === "range") return typeof d.minimum === "number" ? d.minimum : 0;
    if (key === "color") return "#000000";
    return undefined;
  }

  // --- rendering & public handle -------------------------------------------

  render(): Element[] {
    this.nodes = this.fields.map((f) => f.render());
    return this.nodes;
  }

  submit(): boolean {
    this.submitted = true;
    return this.refresh();
  }

  private reload(initial: Record<string, unknown>): void {
    const old = this.nodes;
    this.load(clone(initial));
    const fresh = this.render();
    if (old.length) {
      old[0].before(...fresh);
      old.forEach((n) => n.remove());
    }
  }

  handle(): JsfFormHandle {
    return {
      getValues: () => this.getValues(),
      setValues: (values) => this.reload(values),
      reset: () => this.reload(this.initialValues),
      validate: () => this.submit(),
      validateAsync: () => this.validateAsync(),
      isDirty: () => this.isDirty(),
      markPristine: () => this.markPristine(),
      reloadOptions: () => this.visit((field, shown) => { if (shown) field.syncOptions(true); }),
    };
  }
}

function newCheck(key: string): AsyncCheck {
  let finish = () => {};
  const done = new Promise<void>((resolve) => { finish = resolve; });
  return { key, pending: true, error: "", abort: new AbortController(), done, finish };
}

/** Hidden-set signatures of the last two validations, reported as the fields still flipping. */
function warnUnsettled(previous: string, current: string): void {
  const a = new Set(previous.split("|").filter(Boolean));
  const b = new Set(current.split("|").filter(Boolean));
  const flipping = [...a, ...b].filter((p) => a.has(p) !== b.has(p));
  // eslint-disable-next-line no-console -- the form keeps working on a guess: say so
  console.warn(
    `vanjs-jsf: field visibility did not settle after ${MAX_PASSES} validations; ` +
    `conditions probably depend on each other in a cycle. Still changing: ${flipping.join(", ")}`,
  );
}

/** Adds `jsf-form` (the hook of jsf-defaults.css) to whatever class the caller passed. */
function withFormClass(cls: unknown): string | (() => string) {
  const join = (c: unknown) => (c ? `jsf-form ${String(c)}` : "jsf-form");
  if (typeof cls === "function") return () => join(cls());
  if (cls && typeof cls === "object" && "val" in cls) return () => join((cls as State<unknown>).val);
  return join(cls);
}

export function jsform(attributes: JsformAttributes, ...children: ChildDom[]): JsfFormElement {
  const {
    schema, config, isValid, isDirty, validators, optionSources, errorMessages, theme, layout, widgets, texts, idPrefix,
    onsubmit, onchange, ...formAttrs
  } = attributes;
  if (!schema) {
    throw new Error("JSON Schema is required");
  }
  const cfg: JsfConfig = config ?? {};
  cfg.initialValues ??= {};
  const vanJsfForm = new VanJsfForm(schema, cfg, {
    isValid,
    isDirty,
    validators: validators ?? {},
    optionSources: optionSources ?? {},
    errorMessages,
    theme: theme ?? {},
    layout: layout ?? {},
    widgets: widgets ?? {},
    texts: { ...defaultTexts, ...texts },
    idPrefix: idPrefix ?? `jsf${++formSeq}`,
  });
  const el = form(
    {
      // Validation is json-schema-form's; native constraints (min, maxLength...) are only hints,
      // and a hidden required control must not block the submit.
      noValidate: true,
      ...(formAttrs as Record<string, never>),
      class: withFormClass(formAttrs.class),
      onsubmit: (e: SubmitEvent) => {
        e.preventDefault();
        vanJsfForm.submit();
        onsubmit?.(e);
      },
      ...(onchange ? { onchange: (e: Event) => onchange(vanJsfForm, e) } : {}),
    },
    ...vanJsfForm.render(),
    ...children,
  ) as JsfFormElement;
  el.jsf = vanJsfForm.handle();
  return el;
}
