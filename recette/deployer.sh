#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
[[ "$(git branch --show-current)" == v1-recette-firebase ]] || { echo 'Branche incorrecte'; exit 1; }
git merge-base --is-ancestor 3992c41b0b68031ff0a518ee494b6970e20b7446 HEAD
git diff --quiet 3992c41b0b68031ff0a518ee494b6970e20b7446 HEAD -- firestore.rules storage.rules firebase.json firebase-config.js index.html administration.html recette/hosting.json bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf || { echo 'Fichiers protégés modifiés : validation requise.'; exit 1; }
for bin in node git; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin"; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/public"
for file in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf; do git show "HEAD:$file" > "$WORK/public/$file"; done
node --input-type=module --check < "$WORK/public/srpge.js"
node --input-type=module --check < "$WORK/public/firebase-service.js"
cp recette/hosting.json "$WORK/firebase.json"
echo 'Actualisation du canal recette — interface uniquement, sans publication des règles'
(cd "$WORK"; "${CLI[@]}" hosting:channel:deploy recette --project srpge-actionnaires --expires 30d --non-interactive)
echo 'Succès. Actualisez les deux pages. Aucune modification des règles, données, CORS, facturation ou main.'
