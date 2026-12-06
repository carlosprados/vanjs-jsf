# VanJS-JSF — a JSON Schema Form Library for VanJS

**Generate dynamic UI forms effortlessly with TypeScript and JSON Schema, powered by the JSON Schema Form Headless UI framework.**

**[Live demo](https://carlosprados.github.io/vanjs-jsf/)** · [Changelog](CHANGELOG.md)

## Description

This library provides a robust and flexible solution for dynamically generating user interface (UI) forms using JSON Schema definitions. It is built on **TypeScript** for type safety and leverages the powerful [JSON Schema Form Headless UI](https://github.com/remoteoss/json-schema-form) framework, which you can find documented [here](https://json-schema-form.vercel.app). It ensures a lightweight, modern, accessible, and customizable form-building experience.

### Features

- [x] **Dynamic Form Generation**: Create forms directly from JSON Schema, reducing repetitive coding tasks.
- [x] **Theming API**: Inject CSS classes for every form element via a `theme` object — works with Tailwind, Bootstrap, or any CSS framework.
- [x] **Layout Map**: Control per-field spatial distribution (e.g. grid column spans) without coupling CSS classes to JSON Schema.
- [x] **Customizable**: Tailor form styles, layouts, and behaviours to meet specific UI/UX requirements.
- [x] **Headless UI Integration**: Utilize Headless UI's components for accessible and modern interfaces.
- [x] **TypeScript-first Approach**: Enjoy strong typing and enhanced developer experience with TypeScript.
- [x] **Validation Support**: Easily integrate JSON Schema-based validation for seamless user input handling.
- [x] **Extensible Architecture**: Register your own widgets, or replace the built-in ones, with the `widgets` option.
- [x] **Options from an API**: selects fed by async loaders, reloaded when the fields they depend on change.
- [x] **Custom validators, dirty tracking, collapsible groups and dark mode.**

### Available components

The input type comes from `x-jsf-presentation.inputType` or, when absent, is inferred from the schema (`boolean` → checkbox, `format: "email"` → email, `format: "date"` → date, `object` → fieldset, array of objects → group-array…).

| Input type | Renders | Value |
| --- | --- | --- |
| `text`, `password`, `email`, `url`, `tel`, `search` | `<input>` of that type | string |
| `time`, `datetime-local`, `month`, `week` | native picker | string |
| `color` | colour picker (starts at `#000000`) | string |
| `number` | `<input type="number">` with `min`/`max`/`step` (`step=1` for `integer`) | number |
| `range` | slider plus its current value (starts at `default` or `minimum`) | number |
| `textarea` | `<textarea>` (`rows`, `columns`) | string |
| `select` | `<select>` with an empty first option (`placeholder` is its text); also a string with `enum`, or any field with an [option source](#options-from-an-api) | the option's `const`, numbers kept as numbers |
| `radio` | radio group | the option's `const` |
| `checkbox` | checkbox; `variant: "switch"` renders a toggle | `true`/`false` for booleans, the `const` otherwise |
| `date` | native `<input type="date">`; `picker: "pikaday"` uses Pikaday when its [widget](#date-picker) is registered | `YYYY-MM-DD` |
| `code` | monospace textarea (JSON must parse); CodeMirror with linting when its [widget](#code-editor) is registered | string |
| `file` | drag & drop zone (see below) | file content |
| `hidden` | `<input type="hidden">` | the value as given |
| `fieldset` | `<fieldset>` with its sub-fields; `collapsible: true` makes it a `<details>` ([below](#collapsible-fieldsets)) | nested object |
| multi-select (array with `items.anyOf` or `items.enum`) | one checkbox per option | array of the chosen values |
| array of scalars | editable list with add/remove, honours `minItems`/`maxItems` | array |
| `group-array` (array of objects) | one fieldset per item with add/remove; `if/then/else` in the item schema applies to each item on its own | array of objects |

Every control also takes from `x-jsf-presentation`: `placeholder`, `autocomplete`, `disabled`, `class`, `titleClass`, `descriptionClass`, `errorClass`, `containerClass`; and from the schema: `readOnly`, `maxLength`, `minimum`, `maximum`.

## Getting Started

1. Install the library:

```bash
npm install vanjs-jsf
```

It depends only on json-schema-form and vanjs-core. The CodeMirror editor and Pikaday are optional: install them only if you use them (see [Code editor](#code-editor) and [Date picker](#date-picker)).

2. Import and define your JSON Schema with `x-jsf-presentation` hints:

```typescript
import van from "vanjs-core";
import { jsform } from "vanjs-jsf";

const { div, h1, p, button } = van.tags;

const schema = {
  type: "object",
  properties: {
    userName: {
      type: "string",
      title: "Name",
      "x-jsf-presentation": { inputType: "text" },
    },
    age: {
      type: "number",
      title: "Age",
      "x-jsf-presentation": { inputType: "number" },
    },
  },
  required: ["userName"],
  "x-jsf-order": ["userName", "age"],
};
```

3. Create a config with initial values and render the form:

```typescript
const initialValues = { userName: "Simon" };
const config = {
  strictInputType: false,
  initialValues: initialValues,
  formValues: initialValues,
};

const handleOnSubmit = (e: Event) => {
  e.preventDefault();
  const values = config.formValues;
  alert(`Submitted: ${JSON.stringify(values, null, 2)}`);
};

van.add(
  document.body,
  div(
    h1("json-schema-form + VanJS"),
    p("Dynamic form generated from JSON Schema."),
    jsform(
      {
        name: "my-jsf-form",
        schema: schema,
        config: config,
        onsubmit: handleOnSubmit,
      },
      button({ type: "submit" }, "Submit"),
    ),
  ),
);
```

## File Upload Field

The `file` field type renders a drag & drop zone with file info display. Define it in your schema:

```typescript
const schema = {
  type: "object",
  properties: {
    document: {
      type: "string",
      title: "Upload Document",
      description: "PDF or image, max 5 MB",
      "x-jsf-presentation": {
        inputType: "file",
        accept: ".pdf,.png,.jpg",
        maxSizeMB: 5,
        readAs: "auto",
      },
    },
  },
  "x-jsf-order": ["document"],
};
```

### `readAs` modes

| Value              | Behaviour                                                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"auto"` (default) | Text extensions (json, csv, txt, xml, yaml, md, html, css, js, ts, sql, etc.) are read as text. All other files are read as binary and returned as base64. |
| `"text"`           | Always reads the file as text (`readAsText`).                                                                                                              |
| `"dataURL"`        | Returns a data URL string (`readAsDataURL`).                                                                                                               |
| `"arrayBuffer"`    | Reads as ArrayBuffer and returns base64 (`readAsArrayBuffer`).                                                                                             |

The file content is stored in `formValues` under the field name. Additional metadata is stored as `<fieldName>__fileName`, `<fieldName>__fileSize`, and `<fieldName>__fileType`.

## Values and validation

- **Values are nested as the schema is.** A field `street` inside the object `address` is `formValues.address.street`. `initialValues` may be nested too; the dotted form (`{"address.street": "…"}`) is still accepted.
- **`config.formValues` is reassigned** (not mutated) when the form is built and after every change, so a `Proxy` on `config` sees each update.
- **Hidden fields are left out** of `config.formValues`, but what the user typed is kept: if the field is shown again, its value comes back.
- **An empty input is an absent value**, not `""`: an optional number left blank no longer fails as "must be a number".
- **Falsy initial values are kept**: `0`, `false` and `""` in `initialValues` or `default` are not replaced.
- **`isValid`** (a `State<boolean>`) is set when the form is built and after every change.
- **Errors show once a field is touched**, and on every field after a submit attempt (or `form.jsf.validate()`).
- **Inferred input types**: `jsform()` passes `strictInputType: false` to json-schema-form unless your config sets it. A schema json-schema-form rejects throws an error naming vanjs-jsf.
- **Hidden values are not validated**: a field hidden by a condition (`properties: { x: false }`) keeps what was typed but is neither validated nor submitted, so it never fails as "Not allowed".

> `required` on a boolean only asks for a value, and `false` is one. A checkbox that must be ticked ("I accept the terms") declares `"const": true`.

vanjs-jsf runs on [json-schema-form](https://github.com/remoteoss/json-schema-form) 1.x, the TypeScript rewrite: native JSON Schema validation, no yup or lodash, ESM only. Any of its options (`customJsonLogicOps`, `legacyOptions`, `disallowNewConditionalOptions`…) can be passed in `config`, and `x-jsf-logic` validations and computed values work as documented there.

## Dark mode

`jsf-defaults.css` follows the system theme (`prefers-color-scheme`). To force one, put `class="dark"`/`"light"` or `data-theme="dark"`/`"light"` on the form or any ancestor; the form's `class` can be a `State`:

```typescript
const theme = van.state("dark");
jsform({ schema, class: theme });            // → <form class="jsf-form dark">
document.documentElement.dataset.theme = "dark"; // or for the whole page
```

The palette is written with CSS `light-dark()` (Chrome 123, Firefox 120, Safari 17.5 and later); older browsers get the light palette. The form always gets the class `jsf-form`, which also sets `color-scheme` so native controls (date pickers, checkboxes, scrollbars) follow. Every colour is a CSS variable you can override on `.jsf-form`: `--jsf-fg`, `--jsf-muted`, `--jsf-bg`, `--jsf-surface`, `--jsf-border`, `--jsf-hover`, `--jsf-accent`, `--jsf-accent-bg`, `--jsf-error`, `--jsf-switch-off`, `--jsf-radius`. The CodeMirror editor (`vanjs-jsf/code`) switches between a light and a dark theme with the form.

## Form handle

`jsform()` returns the `<form>` element with a `jsf` property:

```typescript
const formEl = jsform({ schema, config });
formEl.jsf.getValues();            // values of the visible fields
formEl.jsf.setValues({ a: "x" });  // replace the values and re-render
formEl.jsf.reset();                // back to initialValues
formEl.jsf.validate();             // show every error, return validity
formEl.jsf.isDirty();              // values differ from the initial ones?
formEl.jsf.markPristine();         // current values become the baseline (after saving)
formEl.jsf.reloadOptions();        // run every option source again
```

The form is rendered with `novalidate`: validation is json-schema-form's, and native constraints such as `max` or `maxLength` only act as input hints.

## Options from an API

A choice field can take its options from a loader instead of the schema: name it with `x-jsf-presentation.optionsSource` and pass the loader in `optionSources`. A field with a source renders a `<select>` (a multi-select for an array, radios with `inputType: "radio"`), disabled with a "Loading..." option while the loader runs.

```typescript
jsform({
  schema: {
    type: "object",
    properties: {
      connection: { type: "string", title: "Connection", "x-jsf-presentation": { optionsSource: "connections" } },
      table: {
        type: "string", title: "Table",
        "x-jsf-presentation": { optionsSource: "tables", optionsDependsOn: ["connection"] },
      },
    },
  },
  optionSources: {
    connections: async ({ signal }) =>
      (await (await fetch("/api/connections", { signal })).json()).map((c) => ({ label: c.name, value: c.id })),
    tables: async ({ deps, signal }) =>
      deps.connection ? (await fetch(`/api/connections/${deps.connection}/tables`, { signal })).json() : [],
  },
});
```

- A loader receives `{ field, path, values, deps, signal }` and returns `Option[]` (`{ label, value, description?, disabled? }`) or a promise of them.
- **`optionsDependsOn`** lists dotted paths, relative to the object that holds the field (so inside a group-array item they name that item's fields). The loader runs again whenever one of them changes; `deps` carries their values. A load still running is aborted (`signal`) and its result ignored.
- **The loader must return the full list.** A stored value the new options do not include is dropped: change the connection, and the table chosen for the old one goes away instead of being submitted.
- A rejected loader shows "Could not load the options" under the field (`texts.optionsError`) without blocking the form; `jsf.reloadOptions()` retries.
- A loader runs when its field becomes visible, not while it is hidden. A field that names a source the form was not given renders as declared and logs a warning.
- Without `optionsSource`, a loader is looked up like `validators`: by dotted path, path with `*`, or name. Options are a UI aid: to reject other values, keep an `enum` in the schema or add a validator.

## Custom validators

`validators` adds synchronous checks that JSON Schema cannot express. A validator returns the error message, or nothing:

```typescript
jsform({
  schema,
  validators: {
    confirm: (value, { values }) => (value !== values.password ? "Passwords differ" : undefined),
    "people.*.email": (value) => (String(value ?? "").endsWith("@example.com") ? undefined : "Use your work email"),
  },
});
```

Keys are looked up most specific first: the dotted path (`people.0.email`), the path with list indexes as `*` (`people.*.email`), the field name. A validator runs only on visible fields that pass the schema's own validation, and its error counts for `isValid` and shows like any other. A validator on a fieldset or a group-array receives the whole object or array.

### Async validators

A validator may return a promise, e.g. to ask an API whether a name is taken:

```typescript
validators: {
  name: async (value, { signal }) => {
    const res = await fetch(`/api/jobs/exists?name=${encodeURIComponent(String(value ?? ""))}`, { signal });
    return (await res.json()).exists ? "That name is taken" : undefined;
  },
},
onsubmit: async () => {
  if (await formEl.jsf.validateAsync()) save(formEl.jsf.getValues());
},
```

- The first run (on load) starts at once; once a validator has returned a promise, later runs wait for a 300 ms pause in typing, and a check still running is aborted (`signal`).
- The result is cached per value: it runs again only when **its own** value changes, not when other fields do. Cross-field checks belong in synchronous validators.
- While a check runs the form is invalid (`isValid` false, `validate()` false) without showing a message. `jsf.validateAsync()` waits for the checks and returns the final validity: use it on submit.
- A rejected promise shows "Could not check this value" (`texts.validationFailed`) and keeps the field invalid.

## Unsaved changes

Pass `isDirty` (a `State<boolean>`) to know whether the values differ from the initial ones; `jsf.isDirty()` answers the same. After saving, `jsf.markPristine()` makes the current values the baseline. `setValues()` and `reset()` also start a new baseline.

```typescript
const isDirty = van.state(false);
const formEl = jsform({ schema, config, isDirty });
window.onbeforeunload = (e) => { if (isDirty.val) e.preventDefault(); };
```

## Collapsible fieldsets

An object with `"x-jsf-presentation": { "collapsible": true }` renders as a `<details>` whose `<summary>` is the title; `"collapsed": true` starts it closed. A submit that fails on a field inside opens it, so no error stays out of sight. It takes the `fieldset` and `legend` theme classes, plus `jsf-collapsible`.

## Custom widgets

A widget renders the content of one field container. Register widgets by input type, or pick one per field with `x-jsf-presentation.widget`:

```typescript
import { jsform, type Widget } from "vanjs-jsf";
import van from "vanjs-core";
const { input } = van.tags;

const slug: Widget = (ctx) => [
  ctx.label(),
  ctx.description(),
  input({
    ...ctx.attrs(),              // id, name, placeholder, readOnly, aria wiring
    value: String(ctx.getValue() ?? ""),
    oninput: (e: Event) =>
      ctx.setValue((e.target as HTMLInputElement).value.toLowerCase().replace(/\W+/g, "-")),
  }),
  ctx.errorMessage(),
];

jsform({
  schema: {
    type: "object",
    properties: {
      id: { type: "string", title: "Id", "x-jsf-presentation": { inputType: "slug" } },
      title: { type: "string", title: "Title", "x-jsf-presentation": { widget: "slug" } },
    },
  },
  widgets: { slug },
});
```

The context also gives `setWidgetError(msg)` for errors the widget itself detects (they keep the form invalid), `setMeta(key, value)` to store `<name>__<key>` next to the value, `error` and `visible` states, and `theme`/`texts`. `builtinWidgets` is exported, so a custom widget can wrap a built-in one; a `widgets` entry with a built-in key (`text`, `select`…) replaces it.

## Error messages and translation

`errorMessages` sets the validation messages of the whole form, per JSON Schema keyword. A string may name keywords of the same subschema in braces; a function receives the subschema:

```typescript
jsform({
  schema,
  errorMessages: {
    required: "This field is required",
    minLength: "At least {minLength} characters",
    format: (s) => (s.format === "email" ? "Enter a valid email" : "Invalid format"),
  },
});
```

It works by adding `x-jsf-errorMessage` to every subschema before json-schema-form reads the schema, because json-schema-form reports errors as plain text without the keyword that failed. A field's own `x-jsf-errorMessage` wins over the form-wide one, and a template whose keyword the subschema lacks is skipped, so json-schema-form's message stays. `withErrorMessages(schema, messages)` returns the transformed schema if you need it elsewhere.

For a form in Spanish, both sets ship ready:

```typescript
import { errorMessagesEs, jsform, textsEs } from "vanjs-jsf";
jsform({ schema, texts: textsEs, errorMessages: errorMessagesEs });
```

Custom validators return their own messages; write them in the form's language.

## Texts

The strings the library renders itself can be replaced, e.g. for translation (`textsEs` has them all in Spanish):

```typescript
jsform({
  schema,
  texts: {
    add: "+ Añadir",
    remove: "Quitar",
    dropFile: "Suelta un fichero o haz clic",
    dropFileAccept: "Suelta un fichero o haz clic ({accept})",
    clearFile: "Quitar",
    readingFile: "Leyendo…",
    fileTooLarge: "El fichero supera {max} MB",
    fileReadError: "No se pudo leer el fichero",
    selectPlaceholder: "Elige…",
  },
});
```

A group-array's add button takes `x-jsf-presentation.addFieldText` first.

## Code editor

`code` fields render a monospace textarea by default; with `codemirrorType: "json"` it must parse. For the CodeMirror editor, with JSON/JavaScript/TypeScript linting, install its peers and register the widget from `vanjs-jsf/code`:

```bash
npm i codemirror @codemirror/state @codemirror/lang-javascript @codemirror/lang-json @codemirror/lint eslint-linter-browserify globals thememirror
```

```typescript
import { codeWidget } from "vanjs-jsf/code";
jsform({ schema, widgets: { code: codeWidget } });
```

CodeMirror and ESLint load only when a `code` field renders. The editor follows the form's colour scheme (thememirror's `tomorrow` in light, `dracula` in dark), switching when the page does; `createCodeWidget({ themes: { light, dark } })` takes any CodeMirror theme extensions. A field may declare the globals its host injects (`"globals": { "ctx": "readonly" }`) so ESLint does not flag them.

## Date picker

`date` fields render the browser's native date input. For Pikaday on fields with `"x-jsf-presentation": { "inputType": "date", "picker": "pikaday" }`, install it, register the widget from `vanjs-jsf/pikaday` (other date fields stay native) and include its stylesheet, which the library does not load from a CDN:

```typescript
import { dateWidget } from "vanjs-jsf/pikaday";
import "pikaday/css/pikaday.css";
jsform({ schema, widgets: { date: dateWidget } });
```

Without the widget, a `picker: "pikaday"` field renders the native input.

## Theming

By default, vanjs-jsf applies minimal semantic CSS classes (e.g. `jsf-dropzone`, `jsf-file-info`). You can import the default styles:

```typescript
import "vanjs-jsf/dist/jsf-defaults.css";
```

To fully customize the appearance, pass a `theme` object to `jsform()`. Theme classes apply to every element type in the form. Per-field classes defined in `x-jsf-presentation` (e.g. `class`, `titleClass`, `containerClass`) take priority over theme classes.

```typescript
import { jsform, JsfTheme } from "vanjs-jsf";

const myTheme: JsfTheme = {
  // Structure
  container: "mb-4",
  label: "block text-sm font-medium text-gray-700 mb-1",
  description: "text-gray-500 text-xs mb-1",
  error: "text-red-500 text-xs mt-1",
  requiredIndicator: "text-red-500 ml-1",

  // Inputs
  input: "w-full border border-gray-300 rounded px-3 py-2",
  textarea: "w-full border border-gray-300 rounded px-3 py-2 resize-y",
  select: "w-full border border-gray-300 rounded px-3 py-2",
  option: "bg-white",

  // Radio
  radioGroup: "flex flex-col gap-2",
  radioLabel: "flex items-center gap-2 cursor-pointer",
  radioInput: "accent-blue-500",

  // Fieldset
  fieldset: "border border-gray-200 rounded p-4",
  legend: "text-sm font-semibold text-gray-700",

  // File upload
  dropZone:
    "border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-400 transition-colors",
  dropZoneActive:
    "border-2 border-dashed border-blue-500 rounded-lg p-6 text-center cursor-pointer bg-blue-50",
  dropZoneText: "text-gray-500 text-sm m-0",
  fileInfoBar: "mt-2 flex items-center gap-2",
  fileName: "font-semibold",
  fileSize: "text-gray-400 text-sm",
  fileClearButton:
    "text-sm border border-gray-300 rounded px-2 py-0.5 hover:bg-gray-100",
  fileReading: "mt-2 text-gray-400 text-sm",
};

const formEl = jsform({
  schema: mySchema,
  config: { initialValues: {}, formValues: {} },
  theme: myTheme,
  onsubmit: handleSubmit,
});
```

### JsfTheme properties

| Property            | Applies to                                             |
| ------------------- | ------------------------------------------------------ |
| `container`         | Wrapper `<div>` of each field                          |
| `label`             | `<label>` elements                                     |
| `description`       | Description `<div>` below the label                    |
| `error`             | Error `<p>` below the input                            |
| `requiredIndicator` | `<span>` with "\*" next to required field labels       |
| `input`             | `<input>` for text-like, number, range and date fields |
| `textarea`          | `<textarea>` elements                                  |
| `select`            | `<select>` elements                                    |
| `option`            | `<option>` elements inside selects                     |
| `radioGroup`        | Container `<div>` for radio options                    |
| `radioLabel`        | `<label>` wrapping each radio option                   |
| `radioInput`        | `<input type="radio">` elements                        |
| `fieldset`          | `<fieldset>` elements                                  |
| `rangeOutput`       | Current value next to a slider                         |
| `checkboxLabel`     | `<label>` wrapping a checkbox (single or in a group)   |
| `checkboxInput`     | `<input type="checkbox">` elements                     |
| `checkboxGroup`     | Container of a multi-select's checkboxes               |
| `arrayGroupItem`    | `<fieldset>` of each group-array item                  |
| `legend`            | `<legend>` elements (falls back to `label` if not set) |
| `arrayItems`        | Container `<div>` wrapping the list of array items     |
| `arrayRow`          | `<div>` wrapping each array item (input + remove)      |
| `arrayAddButton`    | "Add" button to append a new array item                |
| `arrayRemoveButton` | "Remove" button next to each array item                |
| `dropZone`          | File drop zone container (normal state)                |
| `dropZoneActive`    | File drop zone during dragover                         |
| `dropZoneText`      | Text inside the drop zone                              |
| `fileInfoBar`       | Container for uploaded file info                       |
| `fileName`          | File name `<strong>`                                   |
| `fileSize`          | File size `<small>`                                    |
| `fileClearButton`   | "Clear" button                                         |
| `fileReading`       | "Reading file..." indicator                            |

## Layout

The `layout` attribute lets you assign extra CSS classes to specific field containers, without modifying the JSON Schema. Keys are a dotted path, a path with `*` for list indexes (`people.*.name`), or a field name. This is useful for controlling column spans in CSS grid layouts.

```typescript
import { jsform, JsfTheme, JsfLayout } from "vanjs-jsf";

const theme: JsfTheme = {
  container: "mb-4",
  input: "w-full border rounded px-3 py-2",
  label: "block text-sm font-medium mb-1",
};

const layout: JsfLayout = {
  host: "col-span-2",    // full row
  dbname: "col-span-2",  // full row
  // port, user, password, schema → no entry → default 1 column
};

const formEl = jsform({
  schema: connectionSchema,
  config: { initialValues: {}, formValues: {} },
  theme,
  layout,
});
```

Wrap the form in a grid container to activate the column distribution:

```css
.jsf-grid > form {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 1rem;
}
```

```typescript
const { div } = van.tags;
van.add(document.body, div({ class: "jsf-grid" }, formEl));
```

This produces a layout like:

```text
┌─────────────── host ────────────────┐
│ 192.168.1.176                       │
├────── port ──────┬──── user ────────┤
│ 5432             │ wolfops          │
├──── password ────┬──── schema ──────┤
│ ••••••••         │ public           │
├─────────────── dbname ──────────────┤
│ wolfops_dev                         │
└─────────────────────────────────────┘
```

### Nested fields

For fields inside a fieldset, `layout` supports both the full path and the short name:

```typescript
const layout: JsfLayout = {
  "connection.host": "col-span-2",  // by full path
  port: "col-span-1",              // by short name (also works for nested)
};
```

The full path (`fieldset.fieldName`) is checked first, then the short name.

### Class resolution order

For each element, the resolved class follows this priority:

1. **Per-field class** from `x-jsf-presentation` (e.g. `class`, `titleClass`, `containerClass`)
2. **Theme class** from the `theme` object
3. **Empty string** (no class applied)

Layout classes are appended *after* the resolved container class, so they combine with both per-field and theme classes.

### Visibility

Hidden fields receive the `jsf-hidden` CSS class instead of inline `display: none`. Make sure your CSS includes:

```css
.jsf-hidden {
  display: none;
}
```

This is included in `jsf-defaults.css`.

## Development

```bash
npm install          # Install dependencies
npm run dev          # Start Vite dev server (port 3030)
npm run build        # Compile lib/ → dist/ (tsc, ESM + .d.ts) + copy CSS
npm run lint         # Run ESLint
npm test             # Run the tests (vitest + happy-dom)
npm run test:pack    # Pack and import the package with plain Node ESM
npm run lint:fix     # Run ESLint with auto-fix
```

## Upgrading from 0.8

- CodeMirror and Pikaday are no longer installed with the package. If you use the code editor, install its peers and register `codeWidget` from `vanjs-jsf/code`; for Pikaday, `dateWidget` from `vanjs-jsf/pikaday` (see above). Without them, `code` is a textarea and dates are native.
- `package.json` declares `exports`. Import from `vanjs-jsf`, `vanjs-jsf/code`, `vanjs-jsf/pikaday`, `vanjs-jsf/jsf-defaults.css` or `vanjs-jsf/dist/*`; other deep imports no longer resolve.
- `ValidatorContext` gains `signal`, `JsfTexts` gains `invalidJson` and `validationFailed`: a complete custom `texts` object needs them.

## Upgrading from 0.7

- A field whose name matches an `optionSources` key renders as a select: name your loaders after the field only when you mean it, or use `optionsSource`.
- `layout` keys also match the path with `*` for list indexes (`people.*.name`).
- `jsf-defaults.css` uses `light-dark()`; browsers older than 2024 get the light palette only.
- `WidgetContext` gains `options`, `optionsStatus` and `expanded`. A custom choice widget should read `ctx.options.val` (instead of `ctx.field.options`) to work with option sources.

## Upgrading from 0.6

- json-schema-form 1.x replaces 0.12. Schemas keep working; validation messages may be worded differently.
- A required boolean accepts `false`: use `"const": true` for a checkbox that must be ticked.
- A string with `enum` renders a select (it was a text input).
- The form element gets the class `jsf-form`; `jsf-defaults.css` is restyled on CSS variables, with dark mode.
- An empty `code` field is no longer a JSON parse error.

## Upgrading from 0.5

- Values of fields inside a fieldset are nested (`{address: {street}}`), not dotted keys (`{"address.street"}`).
- `config.formValues` leaves out hidden fields, and blank inputs are absent rather than `""`.
- `config.formValues` is set as soon as the form is built, not only after the first change.
- `date` is the native date input; Pikaday is opt-in with `picker: "pikaday"` and its CSS is no longer fetched from jsdelivr.
- Field ids are prefixed per form (`jsf1-name`) so two forms can share a page; pass `idPrefix` to choose it.
- Fields with types that used to show "unsupported" (`checkbox`, `email`, arrays of objects…) now render.
- An invalid schema throws.

## Publishing

Releases publish from GitHub Actions (`.github/workflows/release.yml`) through npm trusted publishing: no token is stored, and the package carries a provenance statement.

1. Update the version in `package.json` (and `npm install --package-lock-only`).
2. Merge to `main`, tag it and push the tag:

```bash
git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z
```

Add a `## [X.Y.Z]` section to `CHANGELOG.md` first: the workflow checks that the tag matches `package.json` and that the section exists, runs lint, tests, build and `test:pack`, publishes, and creates the GitHub release with that section as its notes. The demo redeploys to GitHub Pages on every push to `main` (`pages.yml`); Dependabot proposes dependency and action updates against `develop`. It needs, once, a trusted publisher on npmjs.com (package settings → Trusted Publisher → GitHub Actions: `carlosprados/vanjs-jsf`, workflow `release.yml`).

`./publish.sh <otp>` remains as a manual fallback: it rebuilds `dist/` and publishes with your npm session and OTP.

The package is available at: https://www.npmjs.com/package/vanjs-jsf

## Contributing

Contributions are welcome! Please submit a pull request if you have ideas, feedback, or improvements. Your contributions will help make this library more robust and useful for the community.

## License

This project is licensed under the Apache 2 License. For details, see the [LICENSE](./LICENSE) file.
