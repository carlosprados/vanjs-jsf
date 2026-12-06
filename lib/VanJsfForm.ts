import van, { ChildDom, State } from "vanjs-core";
import * as jsfModule from "@remoteoss/json-schema-form";
import type { HeadlessFormOutput, JSONSchemaObjectType } from "@remoteoss/json-schema-form";

// json-schema-form declares no `exports`: bundlers take its ESM build (named exports), Node takes
// its CommonJS build, whose names Node cannot detect, so they only arrive under `default`. The
// lookup goes through a function so bundlers see no static `.default` access to warn about.
const interop = <T>(mod: T): T => (mod as { default?: T }).default ?? mod;
const { createHeadlessForm } = interop(jsfModule);

import { VanJsfField, FieldHost } from "./VanJsfField.js";
import type { JsfField, JsfFormElement, JsfFormHandle, JsfWidgets, Widget } from "./types.js";
import { JsfTheme, JsfLayout, JsfTexts, defaultTexts } from "./theme.js";
import { builtinWidgets } from "./widgets/index.js";
import { arrayBounds, blankGroupItem, blankItem, itemTypeOf } from "./widgets/array.js";
import { clone, getIn, setIn } from "./values.js";
import { normalizeSchema } from "./schema.js";

const { form } = van.tags;

const FILE_META = ["fileName", "fileSize", "fileType"];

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
  theme: JsfTheme;
  layout: JsfLayout;
  widgets: JsfWidgets;
  texts: JsfTexts;
  idPrefix: string;
}

export class VanJsfForm implements FieldHost {
  readonly headlessForm: HeadlessFormOutput;
  readonly config: JsfConfig;
  readonly theme: JsfTheme;
  readonly texts: JsfTexts;
  readonly idPrefix: string;
  private readonly layout: JsfLayout;
  private readonly widgets: JsfWidgets;
  private readonly isValid?: State<boolean>;
  private readonly initialValues: Record<string, unknown>;
  /** All values, hidden fields included: json-schema-form evaluates conditions on them. */
  private values: Record<string, unknown> = {};
  fields: VanJsfField[] = [];
  private nodes: Element[] = [];
  private submitted = false;

  constructor(schema: object, config: JsfConfig, opts: FormOptions) {
    this.config = config;
    this.theme = opts.theme;
    this.texts = opts.texts;
    this.layout = opts.layout;
    this.widgets = opts.widgets;
    this.idPrefix = opts.idPrefix;
    this.isValid = opts.isValid;
    this.initialValues = clone(config.initialValues ?? {});
    const headless = createHeadlessForm(normalizeSchema(schema) as JSONSchemaObjectType, {
      // Infer the input type from the schema (boolean → checkbox, format email → email...)
      // unless the caller asks json-schema-form to insist on x-jsf-presentation.inputType.
      strictInputType: false,
      ...config,
      initialValues: clone(this.initialValues),
    }) as HeadlessFormOutput & { isError?: boolean; error?: unknown };
    // json-schema-form only logs a broken schema and returns an empty form: fail loudly instead.
    if (headless.isError) {
      throw new Error(`vanjs-jsf: invalid JSON Schema: ${String(headless.error)}`, { cause: headless.error });
    }
    this.headlessForm = headless;
    this.load(this.initialValues);
  }

  /** Values of the visible fields, nested as the schema is. */
  get formValues(): Record<string, unknown> {
    return this.getValues();
  }

  // --- FieldHost -----------------------------------------------------------

  layoutClass(field: VanJsfField): string {
    return this.layout[field.path.join(".")] || this.layout[field.name] || "";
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
    // handleValidation writes null over hidden fields of the object it gets: give it a copy, so
    // a field that is hidden and shown again keeps what the user typed.
    const { formErrors } = this.headlessForm.handleValidation(clone(this.values));
    let valid = !formErrors;
    this.visit((field, shown) => {
      field.visible.val = field.def.isVisible ?? true;
      const err = getIn(formErrors, field.path);
      field.validationError = typeof err === "string" ? err : "";
      if (shown && field.widgetError) valid = false;
      field.showError(this.submitted);
    });
    if (this.isValid) this.isValid.val = valid;
    this.config.formValues = this.getValues();
    return valid;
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

  /** Calls `fn` on every field with whether it and all its ancestors are visible. */
  private visit(fn: (field: VanJsfField, shown: boolean) => void): void {
    const walk = (fields: VanJsfField[], parentShown: boolean) => {
      for (const f of fields) {
        const shown = parentShown && (f.def.isVisible ?? true);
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
    this.fields = this.buildFields(this.headlessForm.fields as JsfField[], []);
    this.initValues(this.fields, initial);
    this.refresh();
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
    };
  }
}

export function jsform(attributes: JsformAttributes, ...children: ChildDom[]): JsfFormElement {
  const { schema, config, isValid, theme, layout, widgets, texts, idPrefix, onsubmit, onchange, ...formAttrs } =
    attributes;
  if (!schema) {
    throw new Error("JSON Schema is required");
  }
  const cfg: JsfConfig = config ?? {};
  cfg.initialValues ??= {};
  const vanJsfForm = new VanJsfForm(schema, cfg, {
    isValid,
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
