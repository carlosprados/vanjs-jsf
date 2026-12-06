/**
 * `vanjs-jsf/code`: the CodeMirror editor for `code` fields, with JSON/JavaScript/TypeScript
 * linting. It lives in its own entry point so that CodeMirror and ESLint (optional peer
 * dependencies) are only resolved by apps that import it:
 *
 *   import { codeWidget } from "vanjs-jsf/code";
 *   jsform({ schema, widgets: { code: codeWidget } });
 *
 * Without it, `code` fields render the built-in textarea.
 */
import van from "vanjs-core";
import type { Extension } from "@codemirror/state";
import type { Widget, WidgetContext } from "./types.js";
import { codeTextarea } from "./widgets/code.js";

const { div } = van.tags;

const PEERS = "codemirror @codemirror/state @codemirror/lang-javascript @codemirror/lang-json @codemirror/lint eslint-linter-browserify globals thememirror";

export interface CodeWidgetOptions {
  /** Editor themes for each colour scheme. Default: thememirror's `tomorrow` and `dracula`. */
  themes?: { light?: Extension; dark?: Extension };
}

/**
 * Rules the `code` field lints with. These are ESLint's own `eslint:recommended` set, spelled
 * out because `eslint-linter-browserify` ships no config resolver — a bare `Linter` with no
 * `rules` reports parse errors and nothing else, which looks like a working editor while
 * catching none of the mistakes people actually make.
 *
 * Stylistic rules are deliberately absent. A host embedding this editor has no say in the
 * code style of whoever types into it, and flagging every semicolon as an error is worse than
 * flagging nothing: the real diagnostics drown.
 */
const ESLINT_RULES: Record<string, "error"> = {
  "constructor-super": "error",
  "for-direction": "error",
  "getter-return": "error",
  "no-async-promise-executor": "error",
  "no-case-declarations": "error",
  "no-class-assign": "error",
  "no-compare-neg-zero": "error",
  "no-cond-assign": "error",
  "no-const-assign": "error",
  "no-constant-binary-expression": "error",
  "no-constant-condition": "error",
  "no-control-regex": "error",
  "no-debugger": "error",
  "no-delete-var": "error",
  "no-dupe-args": "error",
  "no-dupe-class-members": "error",
  "no-dupe-else-if": "error",
  "no-dupe-keys": "error",
  "no-duplicate-case": "error",
  "no-empty": "error",
  "no-empty-character-class": "error",
  "no-empty-pattern": "error",
  "no-empty-static-block": "error",
  "no-ex-assign": "error",
  "no-extra-boolean-cast": "error",
  "no-fallthrough": "error",
  "no-func-assign": "error",
  "no-global-assign": "error",
  "no-import-assign": "error",
  "no-invalid-regexp": "error",
  "no-irregular-whitespace": "error",
  "no-loss-of-precision": "error",
  "no-misleading-character-class": "error",
  "no-new-native-nonconstructor": "error",
  "no-nonoctal-decimal-escape": "error",
  "no-obj-calls": "error",
  "no-octal": "error",
  "no-prototype-builtins": "error",
  "no-redeclare": "error",
  "no-regex-spaces": "error",
  "no-self-assign": "error",
  "no-setter-return": "error",
  "no-shadow-restricted-names": "error",
  "no-sparse-arrays": "error",
  "no-this-before-super": "error",
  "no-undef": "error",
  "no-unexpected-multiline": "error",
  "no-unreachable": "error",
  "no-unsafe-finally": "error",
  "no-unsafe-negation": "error",
  "no-unsafe-optional-chaining": "error",
  "no-unused-labels": "error",
  "no-unused-private-class-members": "error",
  "no-unused-vars": "error",
  "no-useless-backreference": "error",
  "no-useless-catch": "error",
  "no-useless-escape": "error",
  "no-with": "error",
  "require-yield": "error",
  "use-isnan": "error",
  "valid-typeof": "error",
};

/**
 * Loads CodeMirror + ESLint on demand and mounts the editor into `parent`. These are the
 * heaviest dependencies in the library; importing them here keeps them out of the bundle of
 * forms that have no `code` field.
 */
async function mountCodeEditor(ctx: WidgetContext, parent: HTMLElement, options: CodeWidgetOptions): Promise<void> {
  const [
    { basicSetup, EditorView },
    { Compartment },
    { javascript, esLint },
    { json, jsonParseLinter },
    { lintGutter, linter, forEachDiagnostic },
    eslint,
    globalsModule,
    { dracula, tomorrow },
  ] = await Promise.all([
    import("codemirror"),
    import("@codemirror/state"),
    import("@codemirror/lang-javascript"),
    import("@codemirror/lang-json"),
    import("@codemirror/lint"),
    import("eslint-linter-browserify"),
    import("globals"),
    import("thememirror"),
  ]);
  const themes = { light: options.themes?.light ?? tomorrow, dark: options.themes?.dark ?? dracula };
  const f = ctx.field;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const globals: any = (globalsModule as any).default ?? globalsModule;
  // A `code` field may declare the globals its host injects at runtime. Those names are in
  // no environment preset, so without this every single one of them reads as `no-undef`.
  const fieldGlobals = f.globals && typeof f.globals === "object" ? f.globals : {};
  const eslintConfig = {
    languageOptions: {
      globals: { ...fieldGlobals, ...globals.node },
      parserOptions: { ecmaVersion: 2022, sourceType: "module" },
    },
    rules: ESLINT_RULES,
  };
  const cmTheme = EditorView.theme({
    ".cm-content, .cm-gutter": { "min-height": "150px" },
    ".cm-gutters": { margin: "1px" },
    ".cm-scroller": { overflow: "auto" },
  });
  const parseJson = jsonParseLinter();
  const lang = f.codemirrorType === "json"
    ? [json(), linter((view) => (view.state.doc.length > 0 ? parseJson(view) : []))]
    : [
      javascript({ typescript: f.codemirrorType === "typescript" }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      linter(esLint(new eslint.Linter(), eslintConfig as any)),
    ];
  const themeSlot = new Compartment();
  const view = new EditorView({
    doc: typeof ctx.getValue() === "string" ? (ctx.getValue() as string) : "",
    parent,
    extensions: [
      themeSlot.of(themes[schemeOf(parent)]),
      cmTheme,
      basicSetup,
      lintGutter(),
      ...lang,
      EditorView.editable.of(!(f.readOnly || f.disabled)),
      // The editable element is CodeMirror's, not ours: name it after the field's label.
      EditorView.contentAttributes.of({
        "aria-labelledby": `${ctx.id}-label`,
        "aria-describedby": String(ctx.attrs()["aria-describedby"] ?? ""),
      }),
      // Diagnostics arrive in their own transaction after the linter runs, not with the edit,
      // so every update re-reads them and only edits emit a new value.
      EditorView.updateListener.of((u) => {
        let lintError = "";
        // An empty editor is an absent value (the schema's `required` speaks for it), not a parse
        // error: the JSON linter would otherwise keep an optional field invalid.
        if (u.state.doc.length > 0) {
          forEachDiagnostic(u.state, (d) => {
            if (!lintError && d.severity === "error") lintError = d.message;
          });
        }
        if (u.docChanged) ctx.setValue(u.state.doc.toString() || undefined);
        ctx.setWidgetError(lintError);
      }),
    ],
  });
  followScheme(parent, (scheme) => view.dispatch({ effects: themeSlot.reconfigure(themes[scheme]) }), () => view.destroy());
}

type Scheme = "light" | "dark";

const darkQuery = () => (typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : undefined);

/** The colour scheme the editor sits in: the form's `color-scheme`, else the system's. */
function schemeOf(el: HTMLElement): Scheme {
  const declared = el.isConnected ? getComputedStyle(el).colorScheme : "";
  if (/\bdark\b/.test(declared) && !/\blight\b/.test(declared)) return "dark";
  if (/\blight\b/.test(declared) && !/\bdark\b/.test(declared)) return "light";
  return darkQuery()?.matches ? "dark" : "light";
}

/**
 * Calls `apply` whenever the scheme around `el` changes: the system setting, or a `class` /
 * `data-theme` switched anywhere in the page. Stops, and calls `dispose`, once `el` has left
 * the document.
 */
function followScheme(el: HTMLElement, apply: (scheme: Scheme) => void, dispose: () => void): void {
  let current = schemeOf(el);
  let seen = el.isConnected;
  const check = () => {
    if (!el.isConnected) {
      if (!seen) return;
      observer.disconnect();
      query?.removeEventListener("change", check);
      dispose();
      return;
    }
    seen = true;
    const next = schemeOf(el);
    if (next !== current) apply((current = next));
  };
  const observer = new MutationObserver(check);
  observer.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ["class", "data-theme"] });
  const query = darkQuery();
  query?.addEventListener("change", check);
  // The editor may be built before the form is mounted: settle the scheme once it is.
  requestAnimationFrame(check);
}

/** A `code` widget with other editor themes. */
export function createCodeWidget(options: CodeWidgetOptions = {}): Widget {
  return (ctx) => {
    const editorHost = div({ id: ctx.id, class: "jsf-code" });
    // Missing optional peers: bundlers replace them with a module that throws on load. Keep the
    // field usable with the built-in textarea, and say what to install.
    mountCodeEditor(ctx, editorHost, options).catch((error: unknown) => {
      // eslint-disable-next-line no-console -- the page works, degraded: tell the developer why
      console.warn(`vanjs-jsf/code: CodeMirror could not load (${(error as Error).message}); using a textarea. Install: npm i ${PEERS}`);
      editorHost.replaceWith(codeTextarea(ctx));
    });
    return [ctx.label(), ctx.description(), editorHost, ctx.errorMessage()];
  };
}

/** CodeMirror editor for `code` fields; register it as `widgets: { code: codeWidget }`. */
export const codeWidget: Widget = createCodeWidget();
