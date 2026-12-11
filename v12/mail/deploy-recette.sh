#!/usr/bin/env bash
# Recette only. No Hosting, rules or data migration.
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
[[ "$(git branch --show-current)" == v1.2-recette ]] || { echo 'Branche Recette requise'; exit 1; }
PROJECT=srpge-actionnaires
REGION="$(gcloud firestore databases describe --project="$PROJECT" --database='(default)' --format='value(locationId)')"
[[ "$REGION" == europe-west9 ]] || { echo 'Région inattendue'; exit 1; }
[[ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)')" == True ]] || { echo 'Facturation non active'; exit 1; }
if command -v firebase >/dev/null; then CLI=(firebase); else CLI=(npx --yes firebase-tools); fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
cp -R v12/mail/. "$WORK/"
cd "$WORK"
read -r -p "Adresse du compte actionnaire de test Recette (seul destinataire autorisé) : " TEST_EMAIL
[[ "$TEST_EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo 'Adresse invalide'; exit 1; }
printf 'SRPGE_MAIL_ENABLED=true\nSRPGE_MAIL_TEST_RECIPIENT=%s\nSRPGE_MAIL_REGION=%s\n' "$TEST_EMAIL" "$REGION" > "functions/.env.$PROJECT"
(cd functions; npm install --ignore-scripts --no-audit --no-fund; npm test)
echo 'Les services Cloud Functions, Eventarc, Secret Manager et les envois SMTP peuvent être facturés. Vérifier le budget.'
read -r -p "Autoriser uniquement le déploiement e-mail Recette ? Tapez ACTIVER-MAIL-RECETTE : " OK
[[ "$OK" == ACTIVER-MAIL-RECETTE ]] || exit 1
echo 'À la demande suivante, saisir le mot de passe Hostinger de contact@srpge.ga. Ne pas le mettre dans une commande ni le partager.'
"${CLI[@]}" functions:secrets:set SRPGE_SMTP_PASSWORD --project "$PROJECT"
"${CLI[@]}" deploy --only functions:srpge-mail --project "$PROJECT"
echo 'Fonction Recette publiée. Tester une nouvelle mise à jour administrative sur le compte autorisé. Aucun déploiement Production.'
