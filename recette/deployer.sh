#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
[[ "$(git branch --show-current)" == v1-recette-firebase ]] || { echo 'Branche incorrecte'; exit 1; }
git merge-base --is-ancestor 263b0be867686c555198f0e3cde6ae8a7ab71c01 HEAD
git diff --quiet 263b0be867686c555198f0e3cde6ae8a7ab71c01 HEAD -- storage.rules firebase.json firebase-config.js recette/hosting.json bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf administration.html || { echo 'Fichiers protégés modifiés.'; exit 1; }
for bin in node npm java git python3; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin"; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/public" "$WORK/test"
for file in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf; do git show "HEAD:$file" > "$WORK/public/$file"; done
git show HEAD:firestore.rules > "$WORK/test/firestore.rules"
git show HEAD:firestore.rules > "$WORK/firestore.rules"
git show HEAD:recette/test-rules.mjs > "$WORK/test/test-rules.mjs"
node --input-type=module --check < "$WORK/public/srpge.js"
node --input-type=module --check < "$WORK/public/firebase-service.js"
node --check "$WORK/test/test-rules.mjs"
printf '%s\n' '{"firestore":{"rules":"firestore.rules"},"emulators":{"firestore":{"host":"127.0.0.1","port":8080},"hub":{"host":"127.0.0.1","port":4400},"logging":{"host":"127.0.0.1","port":4500},"ui":{"enabled":false},"singleProjectMode":true}}' > "$WORK/test/firebase.json"
echo '1/3 — Tests de sécurité isolés (émulateur déjà téléchargé si cache conservé)'
(cd "$WORK/test"; npm install --no-audit --no-fund --save-exact firebase@11.10.0 @firebase/rules-unit-testing@4.0.1; "${CLI[@]}" emulators:exec --only firestore --project demo-srpge 'node test-rules.mjs')
echo '2/3 — Publication des règles Firestore (identité privée et suppression des brouillons)'
python3 - "$ROOT/recette/hosting.json" "$WORK/firebase.json" <<'PY'
import json,sys
data=json.load(open(sys.argv[1]));data['firestore']={'rules':'firestore.rules'}
json.dump(data,open(sys.argv[2],'w'))
PY
(cd "$WORK"; "${CLI[@]}" deploy --only firestore:rules --project srpge-actionnaires --non-interactive)
echo '3/3 — Mise à jour du canal de recette existant'
(cd "$WORK"; "${CLI[@]}" hosting:channel:deploy recette --project srpge-actionnaires --expires 30d --non-interactive)
echo 'Succès. Actualisez les deux pages. Aucune suppression, aucun changement Storage, IAM, facturation ou main.'
