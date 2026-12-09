#!/usr/bin/env bash
set -euo pipefail
PROJECT=srpge-actionnaires
BUCKET=gs://srpge-actionnaires.firebasestorage.app
CHANNEL=recette
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
[[ "$(git branch --show-current)" == v1-recette-firebase ]] || { echo 'Branche incorrecte. Arrêt.' >&2; exit 1; }
git merge-base --is-ancestor 5ab1bf64efe50e42c0349ccd0e96ff6e5aef3b27 HEAD || { echo 'Commit testé absent. Arrêt.' >&2; exit 1; }
git diff --quiet 5ab1bf64efe50e42c0349ccd0e96ff6e5aef3b27 HEAD -- index.html administration.html firebase-service.js firebase-config.js firestore.rules storage.rules bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf || { echo 'Les fichiers de base (hors correctif interface srpge.js) ont changé. Nouvelle validation requise.' >&2; exit 1; }
for bin in git gcloud python3 node; do command -v "$bin" >/dev/null || { echo "Commande manquante : $bin" >&2; exit 1; }; done
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/public"
for f in index.html administration.html srpge.js firebase-service.js firebase-config.js bulletin-vierge.pdf convention-actionnaires.pdf statuts-srpge.pdf; do
  git show "HEAD:$f" > "$WORK/public/$f"
done
node --input-type=module --check < "$WORK/public/srpge.js"
cp "$ROOT/recette/hosting.json" "$WORK/firebase.json"
BACKUP="$(mktemp -d "$HOME/srpge-recette-cors.XXXXXX")"
echo '1/3 — Lecture et sauvegarde des paramètres CORS existants'
gcloud storage buckets describe "$BUCKET" --project="$PROJECT" --format='json(cors_config)' > "$BACKUP/before.json"
echo "Sauvegarde : $BACKUP/before.json"
echo '2/3 — Déploiement Hosting temporaire (30 jours ; aucun déploiement live ni des règles)'
(cd "$WORK"; "${CLI[@]}" hosting:channel:deploy "$CHANNEL" --project "$PROJECT" --expires 30d --non-interactive --json) | tee "$BACKUP/deploy.json"
ORIGIN="$(python3 - "$BACKUP/deploy.json" <<'PY'
import json, re, sys
from urllib.parse import urlsplit
data = json.load(open(sys.argv[1]))
urls = set()
def walk(x):
    if isinstance(x, dict):
        for v in x.values(): walk(v)
    elif isinstance(x, list):
        for v in x: walk(v)
    elif isinstance(x, str):
        p = urlsplit(x)
        if p.scheme == 'https' and re.fullmatch(r'srpge-actionnaires--recette(?:-[a-z0-9-]+)?\.web\.app', p.netloc):
            urls.add('https://' + p.netloc)
walk(data)
if len(urls) != 1:
    sys.exit('URL de recette non identifiée de manière certaine. CORS inchangé. Consulter deploy.json.')
print(urls.pop())
PY
)"
echo '3/3 — Ajout de cette origine HTTPS à CORS (conservation des entrées existantes)'
python3 - "$BACKUP/before.json" "$BACKUP/after.json" "$ORIGIN" <<'PY'
import json, sys
raw = json.load(open(sys.argv[1]))
if raw is None: rules = []
elif isinstance(raw, list): rules = raw
elif isinstance(raw, dict) and 'cors_config' in raw: rules = raw['cors_config'] or []
elif raw == {}: rules = []
else: sys.exit('Format CORS inattendu. Aucun changement appliqué.')
if not isinstance(rules, list): sys.exit('Format CORS inattendu.')
out = []
for r in rules:
    if not isinstance(r, dict): sys.exit('Entrée CORS inattendue.')
    r = { {'max_age_seconds':'maxAgeSeconds','response_header':'responseHeader'}.get(k,k):v for k,v in r.items() }
    if not set(r) <= {'origin','method','responseHeader','maxAgeSeconds'}: sys.exit('Clé CORS inconnue. Aucun changement appliqué.')
    out.append(r)
rule = {'origin':[sys.argv[3]],'method':['GET','HEAD'],'responseHeader':['Content-Type'],'maxAgeSeconds':3600}
if rule not in out: out.append(rule)
with open(sys.argv[2], 'w') as f: json.dump(out, f, indent=2)
PY
gcloud storage buckets update "$BUCKET" --project="$PROJECT" --cors-file="$BACKUP/after.json"
gcloud storage buckets describe "$BUCKET" --project="$PROJECT" --format='json(cors_config)'
printf '\nACTIONNAIRE : %s/\nADMINISTRATION : %s/administration.html\n' "$ORIGIN" "$ORIGIN"
echo 'Recette uniquement — comptes et documents fictifs. Aucun déploiement live.'
echo "Journal et sauvegarde CORS : $BACKUP"
