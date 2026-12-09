# SRPGE — Suivi de recette, Romanic et Edan

## État
Le 9 décembre 2026 Edan a confirmé : PDF lisibles dans les deux sens, brouillons, transmission, administration, validation, retour de documents officiels, export Excel fonctionnels sur le canal de recette existant. L'accès Romanic est créé, sa connexion reste à vérifier. Les améliorations sont intégrées à v1-recette-firebase ; main reste inchangée.

Cette branche de préparation ajoute :
- confirmation verte après acquittement Firestore ; verrouillage pendant l'envoi ;
- synthèse des déclarations actives par projet, total actions, souscrit, déclaré et confirmé ;
- identité du compte administrateur connecté (champ facultatif name dans admins/{uid}, sinon email authentifié) ;
- journal administratif privé admin_events, événements créés atomiquement avec la version du dossier, UID/email vérifiés par les règles, horodatage serveur, pas de réécriture/suppression client ;
- registre Excel : une ligne par profil enregistré (y compris sans souscription), déclarations actives regroupées par nom, prénom et UID, puis projet ; montants séparés, nom du validateur et de l'expéditeur ; les comptes Auth sans profil ne sont pas répertoriés ;
- les dossiers historiques ne reçoivent aucun nom rétrospectif inventé.

## IMPORTANT : à déployer après tests isolés
Les règles Firestore changent. Le script recette/deployer.sh exécute les tests de règles sur le projet isolé demo-srpge avant toute publication réelle. Ne pas modifier le canal de recette actif ni ses règles avant validation sur émulateur. Les anciennes règles Storage, le code PDF, les documents et la facturation ne changent pas. Les nouvelles règles admin exigent l'événement atomique ; un ancien client admin sans cet événement ne pourra plus valider après publication des règles. Prévoir une fenêtre coordonnée et actualiser les pages.

## Recette sur émulateurs avant publication
1. Auth : deux admins (un avec name, un sans) et deux actionnaires ; profil enregistré sans souscription ; tester compte Auth sans profil.
2. Actionnaire : brouillon, envoi réussi, échec réseau simulé, double clic, retrait du bandeau sur nouvelle déclaration, synthèse hors brouillons/annulés, plusieurs déclarations d'un même projet.
3. Admin : nom ou email connecté ; validation par A, envoi officiel par B ; auteur/horodatage exacts, accès refusé aux autres comptes sur admin_events et sur les profils d'autrui.
4. Refuser une mise à jour administrative sans événement atomique, un acteur falsifié, un horodatage arbitraire, un événement sans modification du dossier, un événement déjà existant, une mise à jour/suppression d'événement.
5. Contrôler correction et retransmission par l'actionnaire, annulation et nouvelle validation, ajout d'autres documents officiels, anciens dossiers sans historique.
6. Excel : plusieurs profils dont un sans souscription, lignes d'un même UID adjacentes, brouillons/annulations exclus, totaux confirmés distincts des déclarés.
7. Refaire contrôle PDF et isolation fichiers/UID sur le code précédent.

Tests effectués à la préparation : analyse syntaxique JavaScript et test unitaire synthèse (13 actions, 2 projets, exclusion brouillon/annulation). Les règles Firebase et les parcours navigateur ne sont pas encore testés : pas de publication réelle avant ces contrôles.

## Complément dates et regroupement
Les dates de souscription saisies (existante/nouvelle) et les horodatages serveur première/dernière transmission sont distincts, affichés dans les dossiers et l'Excel. Les anciennes dates manquantes restent inconnues. Une ligne par UID de profil, dossiers annulés repliés à l'intérieur. Test de calendrier JS réalisé ; suite de règles ajoutée à recette/test-rules.mjs, à exécuter avant déploiement. Pas de suppression destructive dans le portail. Pour l'effacement des essais, prévoir une liste explicite de comptes/dossiers fictifs et une sauvegarde, puis nettoyage administratif des objets Storage, dossiers Firestore, profils et comptes Auth sans toucher aux comptes admin. 