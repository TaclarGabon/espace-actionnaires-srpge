#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
[[ "$(git branch --show-current)" == v1-production ]] || { echo 'Branche incorrecte'; exit 1; }
git merge-base --is-ancestor e92b0fc35c2ab61ca36ce36e118d4f611e83246d HEAD
git diff --quiet e92b0fc35c2ab61ca36ce36e118d4f611e83246d HEAD -- firebase.json firebase-config.js recette/hosting.json bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf || { echo 'Fichiers protégés modifiés.'; exit 1; }
for bin in node npm java git python3 gcloud curl; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin"; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/public" "$WORK/test"
for file in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf; do git show "HEAD:$file" > "$WORK/public/$file"; done
git show HEAD:firestore.rules > "$WORK/test/firestore.rules"
git show HEAD:firestore.rules > "$WORK/firestore.rules"
git show HEAD:storage.rules > "$WORK/test/storage.rules"
git show HEAD:storage.rules > "$WORK/storage.rules"
git show HEAD:production/test-rules.mjs > "$WORK/test/test-rules.mjs"
TEST_ONLY=false
if [[ "${1:-}" == --tests-only ]]; then TEST_ONLY=true; fi
if ! $TEST_ONLY; then
PROD="${1:-}"
if [[ -z "$PROD" ]]; then read -r -p "ID du NOUVEAU projet Firebase officiel : " PROD; fi
[[ "$PROD" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ && "$PROD" != srpge-actionnaires && "$PROD" != demo-srpge ]] || { echo "Projet officiel distinct obligatoire."; exit 1; }
echo "Cible officielle : $PROD (aucune création de projet ni modification de facturation par ce script)"
read -r -p "Confirmez que le projet est dédié à la production, que ses données sont vierges et que la SRPGE a autorisé son utilisation : tapez OUI : " OK
[[ "$OK" == OUI ]] || exit 1
"${CLI[@]}" apps:sdkconfig WEB --project "$PROD" --non-interactive --json > "$WORK/sdk.json"
python3 - "$PROD" "$WORK/sdk.json" "$WORK/public/firebase-config.js" "$WORK/bucket" <<'PY'
import json,sys
p=sys.argv[1]; raw=json.load(open(sys.argv[2])); config=raw["result"]["sdkConfig"]
assert config["projectId"]==p and config["storageBucket"] in (p+".firebasestorage.app",p+".appspot.com"), "Configuration inattendue"
assert all(config.get(k) for k in ("apiKey","authDomain","appId","messagingSenderId")), "Configuration incomplète"
open(sys.argv[3],"w").write("export const firebaseConfig = "+json.dumps(config,ensure_ascii=False)+";\n")
open(sys.argv[4],"w").write(config["storageBucket"])
PY
BUCKET=$(cat "$WORK/bucket")
TOKEN=$(gcloud auth print-access-token)
for coll in srpge_users srpge_identity dossiers admin_events admin_activity; do
  curl -fsS -H "Authorization: Bearer $TOKEN" "https://firestore.googleapis.com/v1/projects/$PROD/databases/(default)/documents/$coll?pageSize=1" > "$WORK/check.json"
  python3 - "$WORK/check.json" "$coll" <<'PY'
import json,sys
assert not json.load(open(sys.argv[1])).get("documents"), "Données déjà présentes : "+sys.argv[2]+" ; arrêt sans suppression."
PY
done
curl -fsS -H "Authorization: Bearer $TOKEN" "https://firestore.googleapis.com/v1/projects/$PROD/databases/(default)/documents/admins?pageSize=1" > "$WORK/check.json"
python3 - "$WORK/check.json" <<'PY'
import json,sys
assert json.load(open(sys.argv[1])).get("documents"), "Ajoutez d’abord au moins un administrateur habilité dans Firebase."
PY
unset TOKEN
gcloud storage buckets describe "gs://$BUCKET" --project "$PROD" >/dev/null
echo "Configuration et absence de données applicatives contrôlées."
fi
node --input-type=module --check < "$WORK/public/srpge.js"
node --input-type=module --check < "$WORK/public/firebase-service.js"
node --check "$WORK/test/test-rules.mjs"
printf '%s\n' '{"firestore":{"rules":"firestore.rules"},"storage":{"rules":"storage.rules"},"emulators":{"storage":{"host":"127.0.0.1","port":9199},"firestore":{"host":"127.0.0.1","port":8080},"hub":{"host":"127.0.0.1","port":4400},"logging":{"host":"127.0.0.1","port":4500},"ui":{"enabled":false},"singleProjectMode":true}}' > "$WORK/test/firebase.json"
echo '1/3 — Tests de sécurité isolés (émulateur déjà téléchargé si cache conservé)'
(cd "$WORK/test"; npm install --no-audit --no-fund --save-exact firebase@11.10.0 @firebase/rules-unit-testing@4.0.1; "${CLI[@]}" emulators:exec --only firestore,storage --project demo-srpge 'node test-rules.mjs')
if $TEST_ONLY; then echo 'Tests terminés : aucune publication, aucune donnée réelle consultée.'; exit 0; fi
echo '2/3 — Publication des règles Firestore et Storage (corrections de souscriptions)'
python3 - "$ROOT/recette/hosting.json" "$WORK/firebase.json" "$PROD" "$WORK/cors.json" <<'PY'
import json,sys
data=json.load(open(sys.argv[1]));data['firestore']={'rules':'firestore.rules'};data['storage']={'rules':'storage.rules'}
data['hosting']['site']=sys.argv[3]
json.dump(data,open(sys.argv[2],'w'))
json.dump([{'origin':['https://'+sys.argv[3]+'.web.app','https://'+sys.argv[3]+'.firebaseapp.com'],'method':['GET','HEAD'],'responseHeader':['Content-Type'],'maxAgeSeconds':3600}],open(sys.argv[4],'w'))
PY
(cd "$WORK"; "${CLI[@]}" deploy --only firestore:rules,storage --project "$PROD" --non-interactive)
gcloud storage buckets update "gs://$BUCKET" --project "$PROD" --cors-file="$WORK/cors.json"
echo '3/3 — Publication officielle sur le projet dédié'
(cd "$WORK"; "${CLI[@]}" deploy --only hosting --project "$PROD" --non-interactive)
echo "Publication terminée : https://$PROD.web.app/"
echo "Administration : https://$PROD.web.app/administration.html"
echo "NE PAS DIFFUSER avant contrôle de connexion, isolation des données, accès à la copie d’identité et validation SRPGE."
