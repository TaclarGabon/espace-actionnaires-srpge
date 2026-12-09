#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
[[ "$(git branch --show-current)" == v1-recette-firebase ]] || { echo 'Branche incorrecte'; exit 1; }
git merge-base --is-ancestor 8c63805e742bb2b6a87dba12cfddf63313afdce8 HEAD
git diff --quiet 8c63805e742bb2b6a87dba12cfddf63313afdce8 HEAD -- firestore.rules storage.rules firebase.json firebase-config.js firebase-service.js recette/hosting.json bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf recette/test-rules.mjs || { echo 'Fichiers protégés modifiés.'; exit 1; }
for bin in node git; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin"; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/public"
for file in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf; do git show "HEAD:$file" > "$WORK/public/$file"; done
node --input-type=module --check < "$WORK/public/srpge.js"
node --input-type=module --check < "$WORK/public/firebase-service.js"
cp recette/hosting.json "$WORK/firebase.json"
echo 'Actualisation des deux interfaces — canal recette uniquement'
(cd "$WORK"; "${CLI[@]}" hosting:channel:deploy recette --project srpge-actionnaires --expires 30d --non-interactive)
echo 'Succès. Actualisez les deux pages. Aucune modification des règles, données, CORS, facturation ou main.'
