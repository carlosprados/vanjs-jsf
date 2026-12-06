import van, { State } from "vanjs-core";
import type { JsfField, Option, OptionSource, OptionsStatus, Widget, WidgetContext } from "./types.js";
import { JsfTheme, JsfTexts, resolve } from "./theme.js";
import { compact, fieldOptions } from "./util.js";

const { div, label, p, span } = van.tags;

/** What a field needs from the form that owns it. */
export interface FieldHost {
  theme: JsfTheme;
  texts: JsfTexts;
  idPrefix: string;
  layoutClass(field: VanJsfField): string;
  widget(key: string): Widget | undefined;
  getValue(path: readonly string[]): unknown;
  setValue(field: VanJsfField, value: unknown): void;
  setMeta(field: VanJsfField, key: string, value: unknown): void;
  buildFields(defs: JsfField[], parentPath: string[]): VanJsfField[];
  /** Re-applies validation to every field without changing values. */
  refresh(): void;
  optionSource(field: VanJsfField): OptionSource | undefined;
  /** Values of the visible fields. */
  readonly formValues: Record<string, unknown>;
}

/** The run of an async validator for one value of the field. */
export interface AsyncCheck {
  /** The value checked, serialized. */
  key: string;
  pending: boolean;
  error: string;
  abort: AbortController;
  timer?: ReturnType<typeof setTimeout>;
  /** Settles when the check finishes or a newer value replaces it. */
  done: Promise<void>;
  finish: () => void;
}

/** Container types that never hold a value of their own. */
const NON_ARRAY_TYPES = new Set(["file", "code", "group-array"]);

export class VanJsfField {
  /** Replaced after each validation for nested fields (see VanJsfForm.rebind). */
  def: JsfField;
  readonly path: string[];
  readonly id: string;
  readonly visible;
  /** Message on screen: the validation or widget error, once touched or submitted. */
  readonly error = van.state("");
  /** Fieldset sub-fields. */
  children: VanJsfField[] = [];
  /** group-array: sub-fields of each item, rebuilt whenever items are added or removed. */
  items: VanJsfField[][] = [];
  touched = false;
  /** group-array item sub-field: visibility from its item's own conditions. */
  itemVisible: boolean | undefined;
  validationError = "";
  widgetError = "";
  /** Its validator returned a promise once: later runs are debounced and cached per value. */
  asyncValidator = false;
  asyncCheck: AsyncCheck | undefined;
  readonly options: State<Option[]>;
  readonly optionsStatus = van.state<OptionsStatus>("ready");
  readonly expanded: State<boolean>;
  private readonly host: FieldHost;
  /** Dependencies of the last option load, serialized; undefined until the first one. */
  private optionsKey: string | undefined;
  private optionsAbort: AbortController | undefined;

  constructor(def: JsfField, path: string[], host: FieldHost) {
    this.def = def;
    this.path = path;
    this.host = host;
    this.id = `${host.idPrefix}-${path.join("-")}`;
    this.visible = van.state(def.isVisible ?? true);
    this.options = van.state(fieldOptions(def));
    this.expanded = van.state(!def.collapsed);
  }

  get selfVisible(): boolean {
    return this.itemVisible ?? this.def.isVisible ?? true;
  }

  get name(): string {
    return this.def.name;
  }

  get inputType(): string {
    return this.def.inputType;
  }

  /** Key used to pick the widget: `x-jsf-presentation.widget`, else derived from the field. */
  get widgetKey(): string {
    const d = this.def;
    if (typeof d.widget === "string") return d.widget;
    if (d.inputType === "group-array") return "group-array";
    const remote = this.host.optionSource(this) !== undefined;
    const hasOptions = remote || fieldOptions(d).length > 0;
    // json-schema-form reports arrays as a "select"; with options that is a multi-select,
    // without them a repeatable list of scalars.
    if (d.jsonType === "array" && !NON_ARRAY_TYPES.has(d.inputType)) {
      return hasOptions ? "multiselect" : "array";
    }
    // A string with `enum` comes as "text" with options: a fixed list is a select. So is any
    // field whose options come from a source, unless it asked for radios.
    if ((d.inputType === "text" && hasOptions) || (remote && d.inputType !== "radio")) return "select";
    return d.inputType;
  }

  /** This field and every field below it, in document order. */
  *walk(): Generator<VanJsfField> {
    yield this;
    for (const c of this.children) yield* c.walk();
    for (const item of this.items) for (const f of item) yield* f.walk();
  }

  /**
   * Runs the field's option source when it has one and the values it depends on changed since
   * the last run (or always, with `force`). A load still running is aborted and its result ignored.
   */
  syncOptions(force = false): void {
    const source = this.host.optionSource(this);
    if (!source) return;
    const deps = this.optionDeps();
    const key = JSON.stringify(deps);
    if (!force && key === this.optionsKey) return;
    this.optionsKey = key;
    this.optionsAbort?.abort();
    const abort = (this.optionsAbort = new AbortController());
    this.optionsStatus.val = "loading";
    // Called on a microtask: a source that throws synchronously becomes a rejection, and it
    // never runs inside the refresh that triggered it.
    Promise.resolve()
      .then(() => source({ field: this.def, path: this.path, values: this.host.formValues, deps, signal: abort.signal }))
      .then((opts) => {
        if (abort.signal.aborted) return;
        this.options.val = Array.isArray(opts) ? opts : [];
        this.optionsStatus.val = "ready";
        this.dropStaleValue();
      }, () => {
        if (!abort.signal.aborted) this.optionsStatus.val = "error";
      });
  }

  /** Values of `optionsDependsOn`, dotted paths relative to the object holding this field. */
  private optionDeps(): Record<string, unknown> {
    const names = Array.isArray(this.def.optionsDependsOn) ? (this.def.optionsDependsOn as unknown[]) : [];
    const parent = this.path.slice(0, -1);
    return Object.fromEntries(names.map(String).map((n) => [n, this.host.getValue([...parent, ...n.split(".")])]));
  }

  /** A value the new options no longer offer (the connection it belonged to changed) is dropped. */
  private dropStaleValue(): void {
    const value = this.host.getValue(this.path);
    if (value === undefined) return;
    const known = new Set(this.options.rawVal.map((o) => String(o.value)));
    if (Array.isArray(value)) {
      const kept = value.filter((v) => known.has(String(v)));
      if (kept.length !== value.length) this.host.setValue(this, kept);
    } else if (!known.has(String(value))) {
      this.host.setValue(this, undefined);
    }
  }

  showError(showAll: boolean): void {
    const msg = this.validationError || this.widgetError;
    this.error.val = this.touched || showAll ? msg : "";
  }

  attrs(): Record<string, unknown> {
    const d = this.def;
    return compact({
      id: this.id,
      name: this.path.join("."),
      placeholder: d.placeholder,
      readOnly: d.readOnly || undefined,
      disabled: d.disabled || undefined,
      autocomplete: d.autocomplete,
      "aria-required": d.required ? "true" : undefined,
      "aria-describedby": [d.description ? `${this.id}-description` : "", `${this.id}-error`]
        .filter(Boolean).join(" "),
      "aria-invalid": () => (this.error.val ? "true" : "false"),
    });
  }

  private requiredMark(): HTMLElement | null {
    return this.def.required ? span({ class: this.host.theme.requiredIndicator || "" }, " *") : null;
  }

  private context(): WidgetContext {
    const { host, def } = this;
    const theme = host.theme;
    return {
      field: def,
      name: this.name,
      path: this.path,
      id: this.id,
      theme,
      texts: host.texts,
      getValue: () => host.getValue(this.path),
      setValue: (value) => {
        this.touched = true;
        host.setValue(this, value);
      },
      setMeta: (key, value) => host.setMeta(this, key, value),
      setWidgetError: (message) => {
        if (message === this.widgetError) return;
        this.widgetError = message;
        if (message) this.touched = true;
        host.refresh();
      },
      error: this.error,
      visible: this.visible,
      attrs: () => this.attrs(),
      label: () => label(
        { for: this.id, id: `${this.id}-label`, class: resolve(def.titleClass, theme.label) },
        def.label ?? "",
        this.requiredMark(),
      ),
      description: () => def.description
        ? div({ id: `${this.id}-description`, class: resolve(def.descriptionClass, theme.description) }, def.description)
        : null,
      errorMessage: () => p(
        { id: `${this.id}-error`, class: resolve(def.errorClass, theme.error), "aria-live": "polite" },
        () => this.error.val,
      ),
      renderChildren: () => this.children.map((c) => c.render()),
      renderItems: () => {
        const value = host.getValue(this.path);
        const count = Array.isArray(value) ? value.length : 0;
        const templates = () => (typeof def.fields === "function" ? def.fields() : def.fields ?? []);
        this.items = Array.from({ length: count }, (_, i) =>
          host.buildFields(templates(), [...this.path, String(i)]));
        host.refresh();
        return this.items.map((fields) => fields.map((f) => f.render()));
      },
      options: this.options,
      optionsStatus: this.optionsStatus,
      expanded: this.expanded,
    };
  }

  render(): Element {
    const key = this.widgetKey;
    const widget = this.host.widget(key);
    const base = [resolve(this.def.containerClass, this.host.theme.container), this.host.layoutClass(this)]
      .filter(Boolean).join(" ");
    const alwaysHidden = key === "hidden";
    return div(
      compact({
        id: this.def.containerId,
        class: () => (alwaysHidden || !this.visible.val ? `${base} jsf-hidden`.trim() : base),
      }),
      widget
        ? widget(this.context())
        : div({ class: "jsf-unsupported" },
          `Field "${this.name}" unsupported: the type "${key}" has no UI component built yet.`),
    );
  }
}
