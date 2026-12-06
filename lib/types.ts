import type { ChildDom, State } from "vanjs-core";
import type { JsfTheme, JsfTexts } from "./theme.js";

export interface Option {
  label: string;
  value: unknown;
  description?: string;
  disabled?: boolean;
  [key: string]: unknown;
}

/**
 * A field as json-schema-form describes it: the schema keywords it extracts plus every key of
 * `x-jsf-presentation`, flattened onto the same object.
 */
export interface JsfField {
  name: string;
  inputType: string;
  label?: string;
  description?: string;
  jsonType?: string;
  required?: boolean;
  isVisible?: boolean;
  readOnly?: boolean;
  default?: unknown;
  options?: Option[] | null;
  multiple?: boolean;
  checkboxValue?: unknown;
  fields?: JsfField[] | (() => JsfField[]);
  [key: string]: unknown;
}

/** Everything a widget needs to render one field and report its value. */
export interface WidgetContext {
  /** The field as json-schema-form describes it, presentation keys included. */
  field: JsfField;
  name: string;
  /** Path of the value inside the form values, e.g. `["address", "street"]`. */
  path: string[];
  /** DOM id for the control, unique on the page. */
  id: string;
  theme: JsfTheme;
  texts: JsfTexts;
  /** Current value of the field. */
  getValue(): unknown;
  /** Sets the value and revalidates the form. `undefined` removes it from the values. */
  setValue(value: unknown): void;
  /** Stores `<name>__<key>` next to the value, e.g. file metadata. Does not revalidate. */
  setMeta(key: string, value: unknown): void;
  /**
   * An error the widget itself detects (lint error, file too large). It is shown like a
   * validation error and keeps the form invalid until cleared with "".
   */
  setWidgetError(message: string): void;
  /** Message to display, already gated by "touched or submitted". */
  error: State<string>;
  visible: State<boolean>;
  /**
   * Native attributes every control should carry: id, name, placeholder, readOnly, disabled,
   * autocomplete and the aria wiring to the description and error.
   */
  attrs(): Record<string, unknown>;
  label(): HTMLElement;
  description(): HTMLElement | null;
  errorMessage(): HTMLElement;
  /** Rendered child fields (fieldset). */
  renderChildren(): Element[];
  /** group-array: rebuilds the sub-fields of every item from the current value and renders them. */
  renderItems(): Element[][];
  /** Options of a choice field: the schema's, or those its option source loaded. */
  options: State<Option[]>;
  /** "loading" while an option source runs, "error" if it failed. */
  optionsStatus: State<OptionsStatus>;
  /** Collapsible fieldset: whether it is open. Opened on submit when a field inside has an error. */
  expanded: State<boolean>;
}

/** Renders the content of a field container: label, control, description, error. */
export type Widget = (ctx: WidgetContext) => ChildDom;

export type JsfWidgets = Record<string, Widget>;

export type OptionsStatus = "ready" | "loading" | "error";

export interface OptionSourceContext {
  field: JsfField;
  path: string[];
  /** Values of the visible fields when the load starts. */
  values: Record<string, unknown>;
  /** Current values of the fields listed in `x-jsf-presentation.optionsDependsOn`. */
  deps: Record<string, unknown>;
  /** Aborted when a newer load of the same field starts. */
  signal: AbortSignal;
}

/**
 * Loads the options of a choice field, e.g. from an API. It must return the full list: a stored
 * value that is not in it is dropped.
 */
export type OptionSource = (ctx: OptionSourceContext) => Option[] | Promise<Option[]>;

export type JsfOptionSources = Record<string, OptionSource>;

export interface ValidatorContext {
  path: string[];
  /** Values of the visible fields. */
  values: Record<string, unknown>;
  /** Aborted when the value changes before an async check finishes. */
  signal: AbortSignal;
}

type ValidatorResult = string | null | undefined | void;

/**
 * Extra check of a field: returns the error message, or nothing when the value is fine. It may
 * return a promise (e.g. ask an API whether a name is taken): see the README on async validators.
 */
export type Validator = (value: unknown, ctx: ValidatorContext) => ValidatorResult | Promise<ValidatorResult>;

export type JsfValidators = Record<string, Validator>;

export interface JsfFormHandle {
  /** Values of the visible fields, nested as the schema is. */
  getValues(): Record<string, unknown>;
  /** Replaces the values and re-renders the fields. */
  setValues(values: Record<string, unknown>): void;
  /** Back to the initial values; touched state and errors are cleared. */
  reset(): void;
  /** Validates, shows every error and returns whether the form is valid. Pending async checks count as invalid. */
  validate(): boolean;
  /** Like validate(), after waiting for the async validators to finish. */
  validateAsync(): Promise<boolean>;
  /** Whether the values differ from the initial ones (or from the last `markPristine()`). */
  isDirty(): boolean;
  /** Takes the current values as the new baseline of `isDirty()`, e.g. after saving them. */
  markPristine(): void;
  /** Runs every option source again, e.g. after the data behind them changed. */
  reloadOptions(): void;
}

export type JsfFormElement = HTMLFormElement & { jsf: JsfFormHandle };
