#!/bin/bash
# Installs the packed tarball in an empty project and imports it with plain Node ESM: catches
# a dist that only works behind a bundler (extensionless imports, CJS interop).
set -euo pipefail
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$root"
npm run build >/dev/null
tarball=$(npm pack --pack-destination "$work" --silent)
cd "$work"
echo '{"name":"smoke","private":true,"type":"module"}' > package.json
npm install --silent "./$tarball"
node -e "
import('vanjs-jsf').then((m) => {
  if (typeof m.jsform !== 'function') throw new Error('jsform not exported');
  console.log('vanjs-jsf imports in Node:', Object.keys(m).join(', '));
});"
