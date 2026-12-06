#!/bin/bash
# Installs the packed tarball in an empty project and imports it with plain Node ESM: catches
# a dist that only works behind a bundler (extensionless imports, CJS interop).
set -euo pipefail
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$root"
tarball=$(npm pack --pack-destination "$work" --silent)
cd "$work"
echo '{"name":"smoke","private":true,"type":"module"}' > package.json
npm install --silent "./$tarball"
# The optional peers (CodeMirror, Pikaday) are not installed here: the subpath entries must
# still import, since they load them only when a field renders.
node -e "
const m = await import('vanjs-jsf');
if (typeof m.jsform !== 'function') throw new Error('jsform not exported');
const code = await import('vanjs-jsf/code');
if (typeof code.codeWidget !== 'function') throw new Error('vanjs-jsf/code: codeWidget not exported');
const pikaday = await import('vanjs-jsf/pikaday');
if (typeof pikaday.dateWidget !== 'function') throw new Error('vanjs-jsf/pikaday: dateWidget not exported');
for (const css of ['vanjs-jsf/jsf-defaults.css', 'vanjs-jsf/dist/jsf-defaults.css']) import.meta.resolve(css);
console.log('vanjs-jsf imports in Node:', Object.keys(m).join(', '), '+ /code, /pikaday, css');
" --input-type=module
installed=$(ls node_modules | grep -v '^\.' | tr '\n' ' ')
echo "installed: $installed"
case " $installed " in
  *" codemirror "*|*" pikaday "*|*" eslint-linter-browserify "*) echo "optional peers were installed" >&2; exit 1 ;;
esac
