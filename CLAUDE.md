# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

vanjs-jsf is a TypeScript library that generates dynamic UI forms from JSON Schema definitions. It builds on [@remoteoss/json-schema-form](https://github.com/remoteoss/json-schema-form) (headless form logic/validation) and [VanJS](https://vanjs.org/) (lightweight reactive UI framework).

## Git Rules

- **Never work directly on `develop` or `main`**. Always create a feature/fix branch from `develop`.
- **Never commit without notifying the user first.** Always ask before committing.
- **Never push without explicit user approval.** Always ask and wait for confirmation before any `git push`.
- Branch naming: `feature/<description>` or `fix/<description>`.
- Merge flow: feature branch → develop → main.
- **Always create a git tag** (`vX.Y.Z`) on `main` when publishing to npm.

## Commands

```bash
npm run dev      # Start Vite dev server (port 3030, auto-opens browser)
npm run build    # Compile lib/ → dist/ (tsc, ESM + .d.ts) and copy jsf-defaults.css
npm run lint     # Run ESLint on lib/
npm run lint:fix # Run ESLint with auto-fix
npm test         # Run the tests (vitest + happy-dom)
npm run test:pack # Pack the tarball and import it with plain Node ESM (scripts/pack-smoke.sh)
```

## Build Details

- **TypeScript** (build): `tsc` compiles `lib/` → `dist/` as per-module ESM with `.d.ts`. This *is* the published runtime. `dist/index.js` re-exports `jsform` from `./VanJsfForm`; heavy field deps (CodeMirror/ESLint/Pikaday) stay behind dynamic `import()` so the consumer's bundler code-splits them. Strict mode, ESNext target/module.
- **Node-compatible ESM**: `module`/`moduleResolution` are `NodeNext`, so every relative import carries `.js` (TS enforces it). `npm run test:pack` (also in CI) packs the tarball and imports it with plain Node — v0.6.0 shipped extensionless imports and failed in Node.
- **json-schema-form 1.x** (TypeScript rewrite, ESM only, no yup/lodash). It replaces nested field objects on every validation (top-level ones are kept): `VanJsfForm.rebind()` re-points nested `VanJsfField.def`s. It rejects values under a `false` schema, so `refresh()` validates `getValues()` (hidden fields stripped) and repeats until the hidden set settles. It does not expose per-item visibility in group-arrays: `itemForms` runs one headless form over the item schema per group-array.
- **Entry points** (`exports`): `vanjs-jsf` (main), `vanjs-jsf/code` (`lib/code.ts`, CodeMirror editor) and `vanjs-jsf/pikaday` (`lib/pikaday.ts`). CodeMirror, ESLint, thememirror and Pikaday are optional peers, imported only from those subpaths (dynamically, when a field renders): the main entry must never reference them, or a consumer without them fails to bundle. `test:pack` imports every subpath without the peers installed.
- **No bundler**: the package ships unbundled per-module ESM — consumers bundle it themselves. `lib/main.ts` is the demo (served by vite in dev) and is excluded from the package via tsconfig.
- **Release**: needs a `## [X.Y.Z]` section in CHANGELOG.md (its notes become the GitHub release). Pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, which checks tag = package.json version, runs lint/test/build/test:pack and publishes via npm trusted publishing (OIDC, provenance, no token). `publish.sh <otp>` is the manual fallback. Actions are pinned by commit SHA (Dependabot updates them); `pages.yml` deploys the demo from `main`.
- **npm package**: https://www.npmjs.com/package/vanjs-jsf

## Architecture

The library exports `jsform()`, which returns the `<form>` element with a `jsf` handle (`getValues`, `setValues`, `reset`, `validate`):

```
lib/index.ts          → Public exports (jsform, builtinWidgets, defaultTexts, types)
lib/VanJsfForm.ts     → jsform() + VanJsfForm: values, validation, visibility, FieldHost for fields
lib/VanJsfField.ts    → VanJsfField: one field's state (visible, error, touched), ids, common attrs, widget dispatch
lib/widgets/          → Built-in widgets: basic (text-like, number, range, textarea, hidden), choice (select,
                        radio, checkbox, multiselect), date (native), code (textarea fallback), file, array (scalar list, group-array), index (registry + fieldset)
lib/code.ts           → vanjs-jsf/code: CodeMirror widget, theme follows color-scheme
lib/pikaday.ts        → vanjs-jsf/pikaday: date widget with Pikaday for picker: "pikaday"
lib/messages.ts       → errorMessages → x-jsf-errorMessage injected into every subschema (withErrorMessages)
lib/locales/es.ts     → textsEs, errorMessagesEs
lib/types.ts          → JsfField, Widget, WidgetContext, JsfFormHandle
lib/values.ts         → getIn/setIn/clone/deepEqual over the nested values
lib/util.ts           → compact, fieldOptions, lookupByPath (path > path with * > name) for layout/validators/optionSources
lib/theme.ts          → JsfTheme, JsfLayout, JsfTexts
lib/main.ts           → Demo with every field type (not part of the published package)
tests/                → vitest + happy-dom (jsform, features, file-code, a11y with axe-core)
```

### Data Flow

1. `jsform()` calls `createHeadlessForm()` (with `strictInputType: false` unless the config sets it); anything it throws is rethrown as a vanjs-jsf error.
2. `VanJsfForm.buildFields()` maps headless fields to a `VanJsfField` tree (fieldset → `children`; group-array items → `items`, rebuilt by the widget). The headless field objects are never mutated.
3. Values live nested in `VanJsfForm.values`, addressed by each field's `path` (`["address", "street"]`, `["people", "0", "n"]`).
4. A widget calls `ctx.setValue()` → `setIn` → `refresh()`: `handleValidation(getValues())` (hidden fields stripped), `rebind()`, per-item visibility, repeated until the hidden set settles; then each field's `visible`/`error`, `isValid`, and `config.formValues = getValues()` (visible fields only, reassigned so a Proxy sees it).
5. Errors are shown once a field is touched, or on all fields after a submit / `jsf.validate()`.

### Widgets

A widget is `(ctx: WidgetContext) => ChildDom` rendering the inside of the field container (the container and its visibility class belong to `VanJsfField`). The key is `x-jsf-presentation.widget`, else `inputType`, with arrays mapped to `multiselect` (has options, incl. `items.enum`), `array` or `group-array`, and a `text` with options (string `enum`) to `select`. User `widgets` override `builtinWidgets`. To add a type: write a widget in `lib/widgets/` and register it in `lib/widgets/index.ts`.

### JSON Schema Extensions

Fields use `x-jsf-presentation` for UI hints (`inputType`, `widget`, `placeholder`, `variant: "switch"`, `picker: "pikaday"`, `rows`, `columns`, `codemirrorType`, `accept`, `maxSizeMB`, `readAs`, `addFieldText`). Conditional visibility uses standard `allOf` with `if/then/else`. Field order is controlled by `x-jsf-order`.

## Key Patterns

- All UI reactivity through VanJS `van.state()` and `van.derive()` — no other state management
- `refresh()` reads no reactive state: it runs inside the group-array binding
- List widgets re-render rows only on add/remove (a `version` state), never while typing
- Choice widgets rebuild their control inside a binding on `ctx.options`/`ctx.optionsStatus` (option sources), reading the value untracked with `ctx.getValue()`
- `refresh()` also runs custom validators (visible fields without a schema error), starts option loads (`VanJsfField.syncOptions`, keyed by the `optionsDependsOn` values), updates `isDirty` and opens collapsible fieldsets holding an error after a submit; it warns if the hidden set does not settle in `MAX_PASSES`
- `jsf-defaults.css` is built on CSS variables on `.jsf-form` (class added to every form), light by default, dark via `prefers-color-scheme`, `.dark` or `[data-theme=dark]`
