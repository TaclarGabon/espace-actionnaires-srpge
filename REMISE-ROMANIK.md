# SRPGE — Remise technique à Romanic

## Situation au 9 décembre 2026
- Dépôt : TaclarGabon/espace-actionnaires-srpge ; branche de recette : v1-recette-firebase.
- Code fonctionnel de référence : 5ab1bf64efe50e42c0349ccd0e96ff6e5aef3b27. Codex rapporte la réussite des tests sur émulateurs et Chromium (authentification, isolation UID, droits administration, brouillon, envoi, correction, documents, compression, export Excel). Aucun test réel n'est attesté à ce stade.
- Les règles Firestore et Storage de ce commit ont été publiées dans la console selon Edan. Le rôle Firebase Rules Firestore Service Agent du compte de service Storage a été confirmé. CORS était vide avant le déploiement ; sa mise à jour est confirmée ci-dessous.
- Les deux interfaces et la logique métier restent inchangées. Ce complément ajoute uniquement la préparation Hosting et la procédure de recette. Ne pas fusionner main, ni déployer en production.

## Déploiement confirmé — 9 décembre 2026

**Déploiement initial réussi. La nouvelle version préparée ci-dessous nécessite une mise à jour coordonnée par le script de recette.**

- Actionnaires : https://srpge-actionnaires--recette-14kq3yda.web.app/
- Administration : https://srpge-actionnaires--recette-14kq3yda.web.app/administration.html
- Canal : recette ; site : srpge-actionnaires ; version Hosting : 525d7723c82571de.
- Expiration : 8 janvier 2027, 01:13:20 UTC.
- CORS : origine HTTPS exacte ci-dessus ; GET et HEAD ; Content-Type ; maxAgeSeconds 3600.
- Sauvegarde CORS avant opération : null (aucune règle). Journal et sauvegarde conservés dans le dossier Cloud Shell srpge-recette-cors.vn2vd6.
- Source : sortie terminal Firebase CLI et gcloud communiquée par Edan. Déploiement et lecture de la configuration CORS réussis. L'ouverture indépendante des deux URLs depuis les outils de ChatGPT n'a pas abouti (accès réseau indisponible) ; cela ne prouve pas une panne du site.
- **Reste la publication contrôlée des dernières améliorations et leur recette fonctionnelle réelle avant décision de mise en production.** La configuration CORS et le déploiement temporaire ne sont plus à refaire. Ne pas utiliser de données réelles.

### Fiche de validation à compléter par Romanic ou un testeur habilité

| Contrôle | Statut |
|---|---|
| Déploiement Firebase Hosting | Confirmé par CLI |
| CORS limité au domaine de recette | Confirmé par gcloud |
| Ouverture des deux interfaces dans un navigateur | À vérifier |
| Connexion actionnaire et profil | À vérifier |
| Brouillon, transmission et synchronisation entre appareils | À vérifier |
| Dépôt et lecture de pièces fictives | À vérifier |
| Refus de lecture des dossiers/pièces d'un autre actionnaire | À vérifier |
| Accès administration réservé aux UID habilités | À vérifier |
| Correction, validation, retour de document officiel fictif | À vérifier |
| Export Excel et consultation des documents | À vérifier |

## Procédure de redéploiement (uniquement si nécessaire)
Depuis le projet SRPGE, exécuter :

```bash
DIR=$(mktemp -d) && git clone --depth 50 --single-branch --branch v1-recette-firebase https://github.com/TaclarGabon/espace-actionnaires-srpge.git "$DIR" && bash "$DIR/recette/deployer.sh"
```

Le script actualisé vérifie la branche et les fichiers de base, teste les nouvelles règles sur l'émulateur local demo-srpge, puis uniquement si ces tests réussissent publie les règles Firestore et met à jour le canal Hosting recette (expiration 30 jours). Il s'arrête sur erreur. Il ne touche ni main, ni IAM, ni Storage, ni CORS, ni la facturation. Si la publication Firestore réussit mais Hosting échoue, l'ancien client administratif ne peut plus enregistrer les validations ; terminer le déploiement avant de reprendre les essais. Si Firebase CLI n'est pas authentifié, une autorisation Google peut être requise. Aucun token ni clé privée à communiquer. Le canal est accessible à quiconque possède son URL, mais les données sont protégées par Auth et les règles : utiliser exclusivement des comptes et fichiers fictifs. Les PDF statiques déjà présents dans le dépôt sont accessibles publiquement ; confirmer leur diffusion avec la SRPGE. Le script ne téléverse pas le bulletin intelligent historique non raccordé ni les fichiers techniques. Des frais d'usage Firebase restent possibles.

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
- La première exécution du script a réussi. Le canal est déployé ; la validation fonctionnelle du backend réel reste ouverte.
- Le document admins/{uid} existant doit rester associé au véritable compte administrateur. Les données historiques IndexedDB ne sont pas migrées.

## Retour de recette et correctif interface — 9 décembre 2026

Edan confirme sur le serveur réel : connexion aux deux espaces, transmission de dossier et réception administration rapides, annulation visible côté actionnaire, confirmation administrative/document officiel disponible, export Excel réussi. Les fichiers sont récupérés mais le navigateur affichait les octets PDF en texte brut. Correctif commun aux deux espaces : identification par signature PDF/JPEG/PNG/WebP et création d'un Blob typé, refus des formats inconnus. Confirmation d'annulation explicite dans une boîte de dialogue ; dossiers annulés rangés dans une section repliée (aucune suppression), exclus des statistiques et de l'Excel comme auparavant. Souscriptions fermées à l'ouverture, état du dossier personnel vert après sauvegarde complète. Tests locaux de signatures (7 cas) et syntaxe JS effectués ; validation navigateur réelle du correctif après redéploiement nécessaire. Ne pas inscrire d'informations personnelles réelles pendant la recette. Le canal existant doit être mis à jour avec la procédure de redéploiement ci-dessus ; les règles de sécurité et main restent inchangées.

## Dernières améliorations — préparation 9 décembre 2026

Edan confirme les PDF lisibles dans les deux sens et n'a pas encore diffusé le lien à la Task Force. Corrections réunies dans v1-recette-firebase : confirmations de transmission, synthèse actionnaire, une ligne par profil (annulations à l'intérieur), dates de souscription saisies et horodatages serveur de transmission (première et dernière), journal d'administration et Excel groupé. Les dates historiques manquantes restent non renseignées. Les administrateurs voient le nom configuré dans admins/{uid}.name ou leur email authentifié. Aucune suppression définitive dans l'application : nettoyage des données fictives séparé et contrôlé avant production. Les brouillons et annulations sont exclus des statistiques actives. Les règles nouvelles exigent les événements administratifs atomiques et dates serveur. Le script recette/deployer.sh lance les tests isolés avant tout changement réel, puis publie uniquement les règles Firestore et le canal recette. En cas d'échec des tests aucune publication ; en cas d'échec après publication des règles, terminer le redéploiement et actualiser les pages, ne pas utiliser l'ancien client. Aucun changement de Storage, de facturation, de main ni de CORS (le domaine actuel est déjà autorisé). Les tests navigateur restent nécessaires.

## Retours Task Force — mise à jour interface
Le déploiement du 9 décembre (version a12bb01c01c26a99) a réussi, y compris les tests de règles. Mise à jour préparée : inscription/connexion séparées, confirmation du mot de passe et réinitialisation par email, nouveau formulaire indépendant, libellé bulletin, choix de paiement explicite (déjà exigé par les règles), indicateurs colorés et diagnostic, message éditable, onglets par état, filtre par nom et UID. Les brouillons et annulations restent exclus des totaux actifs. Les inscriptions sans profil ne sont pas comptées. Le contrôle de version existant reste la protection serveur contre écrasement concurrent ; aucun verrou de dossier ni présence en ligne n'est encore implémenté. Les saisies de contrôle non enregistrées sont conservées lors des rafraîchissements de même version ; en cas de version différente, avertissement et relecture nécessaire. Aucune suppression définitive. Les règles Firestore et Storage restent inchangées ; recette/deployer.sh met à jour uniquement Hosting. Tests JS syntaxiques, six cas paiement, six statuts et message type réalisés ; tests navigateur et réinitialisation réels à vérifier. Les avertissements de complexité des règles (1000 expressions) observés dans les tests de refus doivent être examinés avant production.

## Console Administration validée le 9 décembre 2026
Interface reprise du HTML approuvé : mêmes styles, accueil, connexion réelle Firebase, menu latéral, compteurs de dossiers filtrés par actionnaire, répertoire et export réel. Les noms sont fournis par les comptes autorisés, pas par un champ libre. Les sessions et consultations sont journalisées dans admin_activity, avec identité authentifiée et horodatages serveur ; signal périodique 60 s, expiration visuelle 180 s, fin estimée si fermeture brutale. L’historique commence à l’activation, aucune donnée passée inventée ; seuls les administrateurs ayant utilisé cette version apparaissent dans la présence. La durée n’est pas du temps de travail effectif. Aucun verrou exclusif, le contrôle de version existant est conservé. Tests de règles ajoutés à recette/test-rules.mjs, script unique exécute les tests avant publication, puis règles et canal recette. Vérifications réalisées ici : syntaxe JS et identifiants HTML ; tests navigateur et règles restent nécessaires. Aucun changement de l’interface actionnaire HTML, ni main, ni Storage, ni CORS. 

## Interfaces finales approuvées — 9 décembre 2026
Les deux fonds d’accueil et la nouvelle console actionnaire sont intégrés dans la branche de recette. Le visuel original de la carte actionnaire reste intact ; le fond reprend le visuel côtier de la maquette HTML validée. Tableau de bord en lecture, sans bouton de déclaration, six menus distincts, formulaire et fichiers réels conservés, accès Firebase existant, totaux à 100 000 FCFA/action, accordéons repliés à l’ouverture. Aucun changement de règles, de données, de Storage, de facturation ou de main. Le script déploie seulement Hosting. Vérifications de syntaxe, identifiants HTML, statuts et totaux réalisées ; validation navigateur réelle nécessaire avant production.

## Retours du 9 décembre — connexion et tri
Champ nom/prénom non modifiable retiré de la connexion administrateur. Identité toujours lue dans admins/{uid}.name (string), sinon email ; renseigner le nom dans les documents admins existants via la console Firebase, sans modifier le rôle. Tri des souscriptions actionnaire de la date de souscription la plus récente à la plus ancienne, dates absentes en dernier ; testé avec dates égales et dossier sans date. Pas de modification des règles ou du stockage. Identification des actionnaires par CNI/passeport à définir avec le CA avant intégration ; aucune collecte ajoutée. Pas de déploiement Firebase effectué à ce stade.

## Dernières corrections de recette
Identification : Passeport ou Carte nationale d’identité, numéro uniquement ; libellé dynamique. Aucun numéro réel en recette. Stockage séparé srpge_identity/{uid}, accès individuel propriétaire/admin, pas de liste, pas de copie dans les souscriptions ni l’export Excel. L’enregistrement du profil exige le choix et le numéro ; les anciens profils restent utilisables et aucune collecte rétroactive automatique. Les numéros ne sont pas vérifiés par l’application. Les administrateurs consultent à la demande dans le groupe du dossier. Suppression Firestore transactionnelle réservée aux brouillons non transmis de leur propriétaire ; les objets Storage associés deviennent inaccessibles via les règles existantes mais restent à purger par une maintenance privilégiée avant production. Déclarations transmises non contrôlées annulables et conservées dans l’accordéon Annulés, dossiers contrôlés à rectifier via administration. Le bouton de correction des brouillons/dossiers retournés est conservé. Pas d’effacement de dossier validé par l’actionnaire. Le tri décroissant des dates et la suppression du champ nom en connexion sont conservés ; renseigner admins/{uid}.name en console pour l’affichage du nom. Tests de règles à exécuter dans Cloud Shell avant publication. Pas de suppression de données existantes par déploiement. Avant production : nettoyer les données fictives et fichiers orphelins, vérifier règles et confidentialité, fixer politique de conservation et exigences d’identification, valider auprès du CA, conserver les comptes autorisés selon décision de transfert.

## Correction de la recette : type et dossiers transmis
Type sans valeur présélectionnée, choix explicite obligatoire avant brouillon ou transmission. Les dossiers transmis sans contrôle confirmé peuvent être modifiés puis retransmis sur la même référence : première transmission inchangée, dernière transmission horodatée par le serveur, version incrémentée. Les dossiers retournés peuvent être complétés ; le paiement déjà confirmé ne peut pas être modifié ou effacé par le propriétaire. Les documents doivent être revérifiés. Les dossiers contrôlés non retournés, validés ou terminés restent protégés. L’enregistrement en brouillon d’un dossier déjà transmis est désactivé dans l’interface. Les tests Firestore/Storage de recette doivent passer avant publication. Le rappel/remplacement versionné des attestations, les demandes de rectification après validation, l’historique complet des modifications actionnaire et la séparation production/recette restent à réaliser. Aucune suppression de données existantes.

## Inscription complète distincte du compte Auth
Un compte créé et abandonné ne figure pas dans le répertoire. Première connexion orientée vers le dossier personnel, blocage des déclarations et corrections avant enregistrement explicite du profil et de la pièce d’identité, sauf annulation et suppression autorisées des dossiers existants. Marqueur registrationComplete=true dans srpge_users, écrit avec identité dans un batch et vérifié par les règles Firestore. Les dossiers utilisent uniquement les coordonnées enregistrées, sans copie du marqueur ou du numéro d’identité ; ils ne créent plus implicitement un profil. Les profils anciens sans marqueur restent consultables et à compléter, sans perte de dossiers. Compteurs et export distinguent inscription, souscription et confirmation administrative, sans préjuger des droits juridiques. Le total des comptes Authentication et la vérification obligatoire de l’adresse e-mail nécessitent une étape supplémentaire avant production ; aucun compteur fictif. Tests de règles à exécuter avant déploiement. Aucun déploiement effectué depuis GitHub.

## Lisibilité du parcours et répertoire (recette)
Barre de paiement verte uniquement à 100 % des montants confirmés. Prochaines actions distinctes actionnaire/administration, aide contextuelle au formulaire et aux contrôles, historique repliable, explication des documents officiels (nature à confirmer par la SRPGE), étapes dans Profil. Répertoire et groupes triés par prénom puis nom ; recherche et sélection dans Actionnaires. Les quatre catégories de personnes sont exclusives : profil à compléter, inscrit sans souscription, souscriptions en cours/à régulariser, à jour (profil complet + toutes les souscriptions actives finalisées, sans pièces manquantes et intégralement payées). Les montants et dossiers sont comptabilisés séparément. Correction de la formulation des pièces déjà contrôlées et durée de session en minutes/secondes (affichage toutes les 5 s, signal serveur inchangé à 60 s). Le bouton de retour pour correction avertit du retrait des documents officiels existants. La validation côté interface bloque les éléments manquants ; aucune règle Firebase modifiée. Les attestations ne sont pas générées automatiquement. Les justificatifs de paiement introuvables, la vérification d’e-mail, le rappel/versionnage des documents, le contrôle serveur complet des validations, le changement de mot de passe/persistance administrative et la production séparée restent à traiter.
