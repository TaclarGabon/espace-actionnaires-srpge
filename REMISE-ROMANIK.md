# SRPGE — Remise technique à Romanik

## Situation au 9 décembre 2026
- Dépôt : TaclarGabon/espace-actionnaires-srpge ; branche de recette : v1-recette-firebase.
- Code fonctionnel de référence : 5ab1bf64efe50e42c0349ccd0e96ff6e5aef3b27. Codex rapporte la réussite des tests sur émulateurs et Chromium (authentification, isolation UID, droits administration, brouillon, envoi, correction, documents, compression, export Excel). Aucun test réel n'est attesté à ce stade.
- Les règles Firestore et Storage de ce commit ont été publiées dans la console selon Edan. Le rôle Firebase Rules Firestore Service Agent du compte de service Storage a été confirmé. CORS était vide lors de la consultation Cloud Shell.
- Les deux interfaces et la logique métier restent inchangées. Ce complément ajoute uniquement la préparation Hosting et la procédure de recette. Ne pas fusionner main, ni déployer en production.

## Une seule commande dans Cloud Shell (Google authentifié)
Depuis le projet SRPGE, exécuter :

```bash
DIR=$(mktemp -d) && git clone --depth 50 --single-branch --branch v1-recette-firebase https://github.com/TaclarGabon/espace-actionnaires-srpge.git "$DIR" && bash "$DIR/recette/deployer.sh"
```

Le script vérifie la branche et le contenu du commit testé, copie uniquement les huit fichiers nécessaires dans un dossier temporaire, déploie sur le canal Hosting recette (expiration 30 jours), récupère son URL réelle et ajoute cette origine précise aux règles CORS existantes après sauvegarde. Il affiche les deux liens et le résultat CORS. Il s'arrête sur erreur. Il n'exécute pas firebase deploy, ne republie pas les règles et ne touche ni main, ni IAM, ni la facturation. Si Firebase CLI n'est pas authentifié, une autorisation Google peut être requise. Aucun token ni clé privée à communiquer. Le canal est accessible à quiconque possède son URL, mais les données sont protégées par Auth et les règles : utiliser exclusivement des comptes et fichiers fictifs. Les PDF statiques déjà présents dans le dépôt sont accessibles publiquement ; confirmer leur diffusion avec la SRPGE. Le script ne téléverse pas le bulletin intelligent historique non raccordé ni les fichiers techniques. Des frais d'usage Firebase restent possibles.

## Recette réelle — une seule séquence
1. Ouvrir les liens affichés. Créer deux comptes actionnaires fictifs distincts ; vérifier un mot de passe erroné et le refus de l'administration pour un actionnaire. Ouvrir l'administration avec le compte Firebase déjà enregistré dans admins/{uid}.
2. Actionnaire A : créer profil fictif et brouillon, joindre une image ou un PDF fictif, déclarer un paiement et transmettre. Vérifier que B ne voit pas le dossier ni les pièces d'A. Tester le dossier depuis un second appareil.
3. Administration : ouvrir le justificatif, vérifier les contrôles, retourner un dossier incomplet ; A corrige et retransmet ; administration confirme et renvoie un PDF fictif. Vérifier l'accès au document dans A, l'export Excel et les statistiques.
4. Si lecture bloquée, vérifier CORS, domaine autorisé Auth si requis, règles actives et accès interservices. Vérifier la lisibilité des photos iPhone et Android ; HEIC n'est pas pris en charge dans le code testé, utiliser JPEG/PNG/WebP/PDF.
5. Nettoyer les comptes/dossiers fictifs par console ou traitement administratif autorisé, confirmer les limites d'inscription, la vérification email, la gestion des abus (App Check et quotas), la protection des pièces, la conservation et le traitement des objets orphelins avant ouverture réelle. Vérifier aussi les PDF de référence et le parcours de récupération de mot de passe (non inclus dans la recette testée).
6. Seulement après validation explicite de la Task Force, planifier une publication stable et le transfert de facturation séparément. Ne pas transmettre de mot de passe, clé de compte de service ou jeton. L'alerte budgétaire n'est pas un plafond garanti.

## Traçabilité
- Les tests émulateurs sont rapportés par Codex ; ils ne constituent pas une validation du backend distant.
- La recette Hosting utilise le projet Firebase cible, non un backend isolé ; n'y mettre aucune donnée réelle.
- Le script et la configuration Hosting sont nouveaux et nécessitent une première exécution réelle. Si le déploiement réussit mais CORS échoue, le canal peut exister : conserver le journal local et ne pas annoncer une recette opérationnelle avant correction.
- Le document admins/{uid} existant doit rester associé au véritable compte administrateur. Les données historiques IndexedDB ne sont pas migrées.
