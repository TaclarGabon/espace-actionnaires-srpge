#!/usr/bin/env bash
# Tests uniquement, sans accès ni publication Firebase réelle.
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
BRANCH="$(git -C "$ROOT" branch --show-current)"
case "$BRANCH" in v1.2-production) SUITE=production;; v1.2-recette|v1.2-recette-messagerie) SUITE=recette;; *) echo 'Branche non V1.2'; exit 1;; esac
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
bash "$ROOT/v12/build-hosting.sh" "$WORK/public"
cp "$ROOT/firestore.rules" "$ROOT/storage.rules" "$ROOT/$SUITE/test-rules.mjs" "$WORK/"
printf '%s\n' '{"firestore":{"rules":"firestore.rules"},"storage":{"rules":"storage.rules"},"emulators":{"firestore":{"host":"127.0.0.1","port":8080},"storage":{"host":"127.0.0.1","port":9199},"hub":{"host":"127.0.0.1","port":4400},"ui":{"enabled":false},"singleProjectMode":true}}' > "$WORK/firebase.json"
cd "$WORK"
node --check test-rules.mjs
npm init -y >/dev/null
npm install --no-audit --no-fund --save-exact firebase@11.10.0 @firebase/rules-unit-testing@4.0.1
npx --yes firebase-tools emulators:exec --only firestore,storage --project demo-srpge 'node test-rules.mjs'
echo 'Tests terminés : aucun déploiement.'
