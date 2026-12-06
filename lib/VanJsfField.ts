import van from "vanjs-core";
import type { JsfField, Widget, WidgetContext } from "./types.js";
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
  private readonly host: FieldHost;

  constructor(def: JsfField, path: string[], host: FieldHost) {
    this.def = def;
    this.path = path;
    this.host = host;
    this.id = `${host.idPrefix}-${path.join("-")}`;
    this.visible = van.state(def.isVisible ?? true);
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
    const hasOptions = fieldOptions(d).length > 0;
    // json-schema-form reports arrays as a "select"; with options that is a multi-select,
    // without them a repeatable list of scalars.
    if (d.jsonType === "array" && !NON_ARRAY_TYPES.has(d.inputType)) {
      return hasOptions ? "multiselect" : "array";
    }
    // A string with `enum` comes as "text" with options: a fixed list is a select.
    if (d.inputType === "text" && hasOptions) return "select";
    return d.inputType;
  }

  /** This field and every field below it, in document order. */
  *walk(): Generator<VanJsfField> {
    yield this;
    for (const c of this.children) yield* c.walk();
    for (const item of this.items) for (const f of item) yield* f.walk();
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
