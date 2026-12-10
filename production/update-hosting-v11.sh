#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PROD=srpge-production
BASE=7c36bfb24e90b1d9049b703441f8f8e2427e4c7c
[[ "$(git branch --show-current)" == v1.1-connexion ]] || { echo 'Branche incorrecte'; exit 1; }
git merge-base --is-ancestor "$BASE" HEAD
git diff --quiet "$BASE" HEAD -- . ':!srpge.js' ':!email-action.html' ':!email-action.js' ':!production/update-hosting-v11.sh' ':!production/V1.1-CONNEXION.md' || { echo 'Modification hors du périmètre connexion : arrêt.'; exit 1; }
for bin in node git python3; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin"; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/public"
for file in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf email-action.html email-action.js; do git show "HEAD:$file" > "$WORK/public/$file"; done
for file in srpge.js firebase-service.js email-action.js; do node --input-type=module --check < "$WORK/public/$file"; done
echo 'Syntaxe JavaScript et périmètre V1.1 contrôlés.'
if [[ "${1:-}" == --check-only ]]; then exit 0; fi
"${CLI[@]}" apps:sdkconfig WEB --project "$PROD" --non-interactive --json > "$WORK/sdk.json"
python3 - "$PROD" "$WORK/sdk.json" "$WORK/public/firebase-config.js" "$ROOT/recette/hosting.json" "$WORK/firebase.json" <<'PY'
import json,sys
p=sys.argv[1]
config=json.load(open(sys.argv[2]))["result"]["sdkConfig"]
assert config["projectId"]==p and config["storageBucket"]==p+".firebasestorage.app", "Configuration inattendue"
assert all(config.get(k) for k in ("apiKey","authDomain","appId","messagingSenderId")), "Configuration incomplète"
open(sys.argv[3],"w").write("export const firebaseConfig = "+json.dumps(config,ensure_ascii=False)+";\n")
hosting=json.load(open(sys.argv[4]));hosting["hosting"]["site"]=p
json.dump(hosting,open(sys.argv[5],"w"))
PY
echo 'Mise à jour Hosting uniquement : aucune modification des règles, comptes ou données.'
read -r -p 'Publier la V1.1 sur srpge-production ? Tapez OUI : ' OK
[[ "$OK" == OUI ]] || exit 1
(cd "$WORK"; "${CLI[@]}" deploy --only hosting --project "$PROD" --non-interactive)
echo 'V1.1 Hosting publiée. Tester la connexion et les liens de vérification avant toute diffusion.'
echo 'Ne personnalisez pas encore l’URL globale des actions e-mail avant de tester les trois parcours.'
