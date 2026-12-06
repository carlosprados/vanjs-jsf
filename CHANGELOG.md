# Changelog

Each release publishes from its tag; the GitHub release takes its notes from the section below
whose heading is `## [X.Y.Z]`.

## [0.9.0] - 2026-12-06

### Breaking

- **CodeMirror and Pikaday are optional peer dependencies.** The package depends only on
  json-schema-form and vanjs-core, saving ~19 MB per install. The CodeMirror editor moved to
  `vanjs-jsf/code` and Pikaday to `vanjs-jsf/pikaday`; register them to keep using them:

  ```ts
  import { codeWidget } from "vanjs-jsf/code";
  import { dateWidget } from "vanjs-jsf/pikaday"; // only for picker: "pikaday"
  jsform({ schema, widgets: { code: codeWidget, date: dateWidget } });
  ```

  and install what they need: `npm i codemirror @codemirror/state @codemirror/lang-javascript
  @codemirror/lang-json @codemirror/lint eslint-linter-browserify globals thememirror` (code),
  `npm i pikaday` (pikaday). Without them, `code` renders a monospace textarea that still
  rejects invalid JSON, and a `picker: "pikaday"` date renders the native input.
- `package.json` declares `exports`: import from `vanjs-jsf`, `vanjs-jsf/code`,
  `vanjs-jsf/pikaday`, `vanjs-jsf/jsf-defaults.css` or `vanjs-jsf/dist/*`.

### Added

- `errorMessages`: messages per JSON Schema keyword for the whole form, with templates filled
  from the schema (`"At least {minLength} characters"`). `errorMessagesEs` and `textsEs` give a
  Spanish form in one line.
- Async validators: a validator may return a promise. It runs after a 300 ms pause in typing,
  aborts the previous check, keeps the form invalid while it runs; `jsf.validateAsync()` waits
  for it.
- The CodeMirror editor follows the form's colour scheme (light `tomorrow`, dark `dracula`);
  `createCodeWidget({ themes })` picks others.
- Accessibility test (axe) over every built-in widget.
- Demo on GitHub Pages; CHANGELOG and GitHub releases from the release workflow; Dependabot.

### Fixed

- The inputs of a list of scalars had no accessible name; they read "Ports 1", "Ports 2"...

### Security

- Workflow actions are pinned by commit, and the publishing job uses no dependency cache.

## [0.8.0] - 2026-12-06

### Added

- Option sources: `optionSources` with `x-jsf-presentation.optionsSource` and
  `optionsDependsOn` load the options of a select, radio or multi-select, reloading when the
  fields they depend on change.
- `validators` per path, path with `*` or name; `isDirty`, `jsf.isDirty()`,
  `jsf.markPristine()`, `jsf.reloadOptions()`; collapsible fieldsets.
- A warning when conditions keep flipping the visible fields.
- Release from CI through npm trusted publishing, with provenance.

### Changed

- `jsf-defaults.css` palette written with `light-dark()`; older browsers get the light one.
- `layout` keys accept `*` for list indexes.

## [0.7.0] - 2026-12-06

### Changed

- json-schema-form 1.x. Validation messages may be worded differently; a required boolean
  accepts `false` (use `const: true` for a checkbox that must be ticked).
- A string with `enum` renders a select.

### Added

- Dark mode and CSS variables in `jsf-defaults.css`; the form gets the class `jsf-form`.
- `if/then/else` inside a group-array item applies to each item.

## [0.6.1] - 2026-12-06

### Fixed

- The package imports from plain Node ESM (relative imports carry `.js`).

## [0.6.0] - 2026-12-06

### Added

- Nested values, a widget registry, every HTML5 input type, multi-selects, scalar lists and
  group-arrays, `texts`, `idPrefix`, the `form.jsf` handle.

Earlier versions: see the git history.
