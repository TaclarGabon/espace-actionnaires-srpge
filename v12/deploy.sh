#!/usr/bin/env bash
# Déploiement V1.2 séparé par environnement. Aucun changement de compte, Storage, IAM ou facturation.
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
[[ -z "$(git status --porcelain)" ]] || { echo 'Dépôt modifié : arrêt.'; exit 1; }
case "$(git branch --show-current)" in
 v1.2-recette) PROJECT=srpge-actionnaires; CHANNEL=recette; APP=1:515589931184:web:9c5547f099eff67ed03b75;;
 v1.2-recette-messagerie)
  [[ "${1:-}" == --messagerie ]] || { echo 'Branche de travail : utiliser uniquement --messagerie'; exit 1; }
  PROJECT=srpge-actionnaires; CHANNEL=recette; APP=1:515589931184:web:9c5547f099eff67ed03b75;;
 v1.2-production) PROJECT=srpge-production; CHANNEL=live; APP=1:1019384454792:web:d768e368e94aff5b7c093d;;
 *) echo 'Branche V1.2 requise'; exit 1;;
esac
if [[ "${1:-}" == --messagerie ]]; then
 [[ "$(git branch --show-current)" == v1.2-recette-messagerie && "$PROJECT" == srpge-actionnaires ]] || { echo 'Correctif messagerie réservé à la branche de travail Recette.'; exit 1; }
fi
for bin in git node npm java python3 gcloud; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin"; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
echo "Cible : $PROJECT / $CHANNEL"
bash v12/test.sh
bash v12/build-hosting.sh "$WORK/public"
"${CLI[@]}" apps:sdkconfig WEB "$APP" --project "$PROJECT" --non-interactive --json > "$WORK/sdk.json"
python3 - "$PROJECT" "$APP" "$WORK/sdk.json" "$WORK/public/firebase-config.js" "$ROOT/recette/hosting.json" "$WORK/firebase.json" <<'PY'
import json,sys
p,app,src,out,host,dest=sys.argv[1:]
c=json.load(open(src))["result"]["sdkConfig"]
assert c["projectId"]==p and c["appId"]==app and c["storageBucket"]==p+".firebasestorage.app","Configuration Firebase inattendue"
assert all(c.get(k) for k in ("apiKey","authDomain","messagingSenderId"))
open(out,"w").write("export const firebaseConfig = "+json.dumps(c)+";\n")
config=json.load(open(host))
config["hosting"]["site"]=p
config["firestore"]={"rules":"firestore.rules"}
json.dump(config,open(dest,"w"))
PY
cp firestore.rules "$WORK/firestore.rules"
# Correctif d'interface après migration : aucune publication de règles, aucune migration.
if [[ "${1:-}" == --hosting-only || "${1:-}" == --messagerie || "${1:-}" == --suivi-mail ]]; then
 [[ "$CHANNEL" == recette ]] || { echo 'Ce mode est réservé à la Recette.'; exit 1; }
 python3 - "$PROJECT" <<'PY'
import sys,json,urllib.request,subprocess
token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
url="https://firestore.googleapis.com/v1/projects/"+sys.argv[1]+"/databases/(default)/documents/srpge_config/quota_global_v12"
with urllib.request.urlopen(urllib.request.Request(url,headers={"Authorization":"Bearer "+token}),timeout=30) as r:
    marker=json.load(r)
if not marker.get("fields",{}).get("ready",{}).get("booleanValue",False):
    sys.exit("Migration non confirmée : arrêt sans publication.")
PY
 if [[ "${1:-}" == --suivi-mail ]]; then
  [[ "$(git branch --show-current)" == v1.2-recette ]] || { echo "Branche Recette requise."; exit 1; }
  echo "Publication du suivi SMTP en Recette : aucune migration ni modification du service d’envoi."
  (cd "$WORK"; "${CLI[@]}" deploy --only firestore:rules,hosting --project "$PROJECT" --non-interactive)
  echo "SUIVI SMTP RECETTE DEPLOYE (lien permanent)"
  exit 0
 fi
 if [[ "${1:-}" == --messagerie ]]; then
  echo "Publication Recette : règles Firestore puis interface. Aucune migration, aucune modification SMTP ou des dossiers."
  (cd "$WORK"; "${CLI[@]}" deploy --only firestore:rules --project "$PROJECT" --non-interactive)
 else
  echo "Correctif Hosting Recette uniquement ; aucune modification des règles ou données."
 fi
 (cd "$WORK"; "${CLI[@]}" hosting:channel:deploy recette --project "$PROJECT" --expires 30d --non-interactive)
 exit 0
fi
python3 v12/migrate-quota.py "$PROJECT"
# Arrêt avant publication si la migration a déjà été activée.
python3 - "$PROJECT" <<'PY'
import sys,json,urllib.request,urllib.error,subprocess
token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
url="https://firestore.googleapis.com/v1/projects/"+sys.argv[1]+"/databases/(default)/documents/srpge_config/quota_global_v12"
try:
    with urllib.request.urlopen(urllib.request.Request(url,headers={"Authorization":"Bearer "+token}),timeout=30) as r:
        marker=json.load(r)
except urllib.error.HTTPError as e:
    if e.code!=404: raise
    marker={}
if marker.get("fields",{}).get("ready",{}).get("booleanValue",False):
    sys.exit("Migration déjà activée : arrêt. Ne pas réinitialiser les compteurs.")
PY
if [[ "${1:-}" != --apply ]]; then
 echo 'Préparation et vérifications terminées. Aucune modification distante.'
 exit 0
fi
echo 'ATTENTION : suspendre toutes les saisies et vérifier une sauvegarde avant de continuer.'
echo 'En production : la recette V1.2 doit déjà avoir été validée.'
read -r -p "Maintenance et sauvegarde confirmées pour $PROJECT ? Tapez PUBLIER-$PROJECT : " OK
[[ "$OK" == "PUBLIER-$PROJECT" ]] || exit 1
(cd "$WORK"; "${CLI[@]}" deploy --only firestore:rules --project "$PROJECT" --non-interactive)
python3 v12/migrate-quota.py "$PROJECT" --apply
if [[ "$CHANNEL" == recette ]]; then
 (cd "$WORK"; "${CLI[@]}" hosting:channel:deploy recette --project "$PROJECT" --expires 30d --non-interactive)
else
 (cd "$WORK"; "${CLI[@]}" deploy --only hosting --project "$PROJECT" --non-interactive)
fi
echo "V1.2 publiée : $PROJECT / $CHANNEL. Vérifier les parcours avant de reprendre les saisies."
