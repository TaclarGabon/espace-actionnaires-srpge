# SRPGE — Recette Firebase

- `index.html` ouvre l’espace Actionnaire. La création de compte y est disponible.
- `administration.html` ouvre l’espace Administration. L’accès exige un document `admins/{uid}` pour le compte Firebase Auth. Les deux pages ont des sessions distinctes.
- Les profils sont enregistrés dans `srpge_users/{uid}`, les souscriptions dans `dossiers/{id}` et les pièces dans Storage sous `dossiers/{uid}/{id}/{catégorie}/{fichier}`. Le paiement déclaré et le contrôle bancaire manuel figurent dans le dossier. Les documents officiels transmis sont visibles dans « Mes souscriptions » et « Documents officiels ».
- Les pièces peuvent être des PDF, JPEG, PNG ou WebP, avec 10 fichiers maximum par catégorie et 10 Mo (10 000 000 octets) maximum par fichier après compression. Les PDF sont conservés à l’identique. Les photos de plus de 1 Mo sont réencodées si le résultat est plus léger, avec un côté long de 3 200 pixels maximum pour l’image réencodée et une qualité JPEG de 90 %.

## Recette locale avec données fictives

Avec le CLI Firebase et Java 21 installés, lancer les émulateurs et un serveur HTTP depuis ce dossier.

```sh
firebase emulators:start --project demo-srpge --only auth,firestore,storage
python3 -m http.server 3000 --bind 127.0.0.1
```

Ouvrir `http://127.0.0.1:3000/index.html?emulators` ou `http://127.0.0.1:3000/administration.html?emulators`. Le paramètre active les émulateurs uniquement sur `localhost` et `127.0.0.1`. Créer un compte administrateur fictif dans Auth et ajouter son document `admins/{uid}` dans Firestore via l’interface des émulateurs si elle est activée, ou via le SDK Admin connecté à l’émulateur. Le SDK Web est chargé depuis `www.gstatic.com`.

## Vérifications avant publication des règles

- Comparer les règles proposées avec les règles effectivement actives de `srpge-actionnaires`. Vérifier que le compte administrateur possède un document `admins/{uid}` dans la base Firestore par défaut. L’existence de ce document accorde le rôle, conformément aux deux jeux de règles proposés.
- Vérifier l’autorisation du service Cloud Storage à consulter Firestore pour évaluer ses règles interservices. Vérifier également la configuration CORS du bucket pour les origines de recette autorisées, requise par `getBlob()` pour la lecture authentifiée.
- Les dossiers enregistrés dans IndexedDB sur une ancienne version restent dans le navigateur d’origine. Une reprise de ces dossiers demanderait d’identifier leurs propriétaires Firebase avant toute importation. Le code de recette sauvegarde les nouveaux dossiers directement dans Firebase.
- Un envoi interrompu après le transfert de fichiers peut laisser des objets orphelins. Les règles contrôlent leur lecture à partir des références enregistrées dans le dossier. Le nettoyage de ces objets nécessite un traitement côté administration Firebase.
