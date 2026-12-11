# SRPGE V1.2 — passage en service
## Règle fonctionnelle
40 actions SRPGE cumulées par actionnaire, tous projets confondus (maximum global de 4 000 000 FCFA au prix de 100 000 FCFA/action). Les dossiers transmis, à corriger, validés et finalisés sont comptés. Brouillons et annulés exclus. Aucun transfert entre recette et production. Le compteur est par compte UID authentifié ; le contrôle des éventuels comptes doublons d’une même personne relève de l’administration. Les anciens dépassements restent en base ; correction/annulation selon les droits existants, pas de finalisation tant que le cumul dépasse 40.

## Contrôles avant publication
- Exécuter `bash v12/test.sh` (projet d'émulateur demo-srpge uniquement) ou consulter GitHub Actions.
- Tester le formulaire (30 + 10 sur deux projets, refus de 30 + 11 et de toute action supplémentaire sur un autre projet), navigation paysage, fichier HEIC réel, remplacement de pièce, lecture des notifications sur deux appareils et confidentialité.
- Vérifier les règles de sécurité et le double rôle : ne pas publier si un test échoue.
- Compiler la version Hosting avec `bash v12/build-hosting.sh <dossier-vide>`. Le paquet heic-to@1.6.7 est téléchargé au build et servi localement ; aucune pièce envoyée au convertisseur externe.

## Migration et déploiement (à réaliser par un opérateur habilité)
1. Fenêtre de maintenance annoncée, sauvegarde vérifiée, suspendre toute saisie et tout autre déploiement.
2. Préparer les fichiers Hosting avec le SDK du bon projet. Vérifier les documents de référence.
3. Publier les nouvelles règles Firestore seulement si les tests sont verts. Les quotas restent bloqués tant que le marqueur n'est pas prêt. Ne pas modifier Storage, Auth ni les comptes.
4. Rapport lecture seule : `python3 v12/migrate-quota.py srpge-actionnaires` ou `python3 v12/migrate-quota.py srpge-production` selon la branche.
5. Migration : même commande avec `--apply`. Vérifie que le code des règles est publié sur le projet cible, bloque les quotas pendant l'initialisation, conserve les anciens dossiers et ne supprime rien. Ne jamais lancer deux migrations simultanées.
6. Déployer Hosting dans le canal recette existant en premier ; valider en recette avant la production. En production, uniquement le site srpge-production. L'ancien script V1.0 exige des données vierges et le V1.1 est limité à Hosting : ne pas les réutiliser.
7. Si la migration échoue, garder l'application en maintenance, ne pas forcer ready=true. Reprendre après analyse des erreurs. Après activation, ne pas revenir aux anciennes règles sans procédure de cohérence des compteurs.
8. Le nettoyage des tests doit inclure dossiers, pièces, quotas et messages associés, sans supprimer les administrateurs autorisés. Aucune suppression automatique dans ces scripts.

## Notifications et courriels
Les nouveaux événements de dossier sont historisés dans srpge_messages/{uid}/items/{id_version}, avec lecture synchronisée. Les anciens messages écrasés avant V1.2 ne peuvent pas être reconstruits. Les messages ne constituent pas une messagerie libre. L'administration voit les dossiers transmis et retransmis dans sa liste existante.

`v12/mail-bridge.mjs` est une préparation non déployée. Installer un service de courriel institutionnel (ex. Trigger Email sur srpge_mail) et faire valider les coûts, l'adresse expéditrice, la localisation et les autorisations. L'accès client à la collection de courriels doit rester refusé. Ne jamais mettre de secret SMTP dans le dépôt. La fonction est inactive tant que le marqueur d'activation côté serveur n'est pas créé. En recette, seuls les destinataires de test explicitement autorisés sont acceptés. Envoi à l'adresse Auth vérifiée, pas à l'adresse fournie par le navigateur. Les pièces ne sont pas attachées dans cette première préparation : pour des PDF officiels en pièces jointes, valider une architecture SMTP serveur capable de lire les fichiers privés et gérer les limites de taille, de confidentialité, les erreurs et les doublons. Ne pas créer de liens Storage publics.

## Terminologie
Actions SRPGE affectées aux projets, jamais « actions de filiale » ; plafond global de 40 par actionnaire. La souscription existante correspond à un engagement antérieur ; la nouvelle à un nouvel engagement. Les documents officiels doivent être établis et signés par la SRPGE.

## Pièce d’identité gabonaise
Passeport ou CNI délivré(e) par le Gabon, expiré(e) ou non. La date d’expiration reste renseignée et informative ; elle ne bloque plus le dossier. Le pays émetteur est confirmé explicitement par l’actionnaire (issuer GA). L’administration vérifie l’origine et l’authenticité sur la copie ; la déclaration ne prouve pas la nationalité. Les anciens profils sans ce champ doivent confirmer leur pièce et réenregistrer leur profil ; aucune origine n’est attribuée automatiquement, aucune pièce ou souscription n’est supprimée. Les éventuelles exigences ultérieures du notaire restent distinctes. En recette, uniquement des documents fictifs.
