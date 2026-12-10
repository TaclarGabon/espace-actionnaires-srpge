#!/usr/bin/env bash
# Préparation locale, aucune connexion Firebase ni publication.
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${1:?Indiquer un dossier de préparation vide}"
mkdir -p "$DEST"
DEST="$(cd "$DEST" && pwd)"
[[ -z "$(ls -A "$DEST")" ]] || { echo 'Dossier non vide : arrêt'; exit 1; }
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
cd "$ROOT"
for f in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf; do cp "$f" "$DEST/"; done
for f in email-action.html email-action.js; do if [[ -f "$f" ]]; then cp "$f" "$DEST/"; fi; done
# Version figée ; le décodeur est livré avec le site, sans service de conversion externe.
(cd "$WORK"; npm init -y >/dev/null; npm install --ignore-scripts --no-audit --no-fund --save-exact heic-to@1.6.7; node --input-type=module -e "import {fileURLToPath} from 'node:url'; console.log(fileURLToPath(import.meta.resolve('heic-to/csp')))" > entry.txt)
ENTRY="$(cat "$WORK/entry.txt")"
PKG="$WORK/node_modules/heic-to"
[[ "$ENTRY" == "$PKG/"* && -f "$ENTRY" ]] || { echo 'Décodeur introuvable'; exit 1; }
mkdir -p "$DEST/vendor/heic-to"
cp -R "$PKG"/. "$DEST/vendor/heic-to/"
REL="${ENTRY#"$PKG/"}"
python3 - "$DEST/firebase-service.js" "$REL" <<'PY'
import sys,pathlib
f=pathlib.Path(sys.argv[1]);s=f.read_text();old='./vendor/heic-to/csp/heic-to.js'
assert old in s
f.write_text(s.replace(old,'./vendor/heic-to/'+sys.argv[2]))
PY
for f in srpge.js firebase-service.js email-action.js; do if [[ -f "$DEST/$f" ]]; then node --input-type=module --check < "$DEST/$f"; fi; done
echo 'Fichiers Hosting prêts (décodeur local inclus). Aucun déploiement effectué.'
