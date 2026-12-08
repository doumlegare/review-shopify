# Review

**Français** · [English](README.en.md)

Review recueille les avis produits dans Shopify. L’espace marchand affiche les avis lus et non lus, les avis publiés qui attendent une réponse, les signalements, les produits du catalogue et les clients ayant laissé un avis. Il présente aussi le volume, la note moyenne et l’évolution des avis sur 7, 30 ou 90 jours.

Les signalements et l’état de lecture sont partagés par l’équipe de la boutique. Une réponse publiée s’affiche sous l’avis dans le bloc de la fiche produit. Le répertoire Clients regroupe les auteurs d’avis par adresse courriel saisie lors de la soumission. Il ne nécessite aucun accès au carnet d’adresses Shopify.

## Exécution locale

1. Installer Node.js 24 et lancer `npm ci`.
2. Copier [`review.config.example.json`](review.config.example.json) vers `review.config.json` et lancer `npm run configure`. Les valeurs de l’exemple suffisent pour une base de test locale.
3. Définir `SHOPIFY_API_SECRET` dans un fichier `.dev.vars` local si les tests en ont besoin.
4. Appliquer les migrations avec `npx wrangler d1 migrations apply DB --local`.
5. Lancer `npm run dev` pour Next.js ou `npm run preview` pour le runtime du Worker.
6. Lancer `npm run types` pour vérifier le code, puis `shopify app build` pour vérifier l’extension une fois le projet lié à une application Shopify.

## Configurer une boutique

1. Ouvrir Review dans **Applications**, puis **Paramètres**, et enregistrer le courriel de notification.
2. Ouvrir **Boutique en ligne → Thèmes → Personnaliser**. Choisir un modèle produit et ajouter **Review · Product reviews** depuis les blocs d’application. Choisir la disposition et la couleur des étoiles dans les réglages du bloc.
   Le formulaire accepte jusqu’à trois photos facultatives (JPG, PNG ou WebP). Les photos sont réduites et leurs métadonnées sont retirées. L’équipe peut les ouvrir depuis la boîte d’avis avant de publier l’avis.
3. Déposer un avis de test et le publier depuis Review pour vérifier le bloc, la réponse et les deux courriels.
4. Pour afficher la note dans les modules natifs du thème, choisir **Synchroniser les étoiles Shopify** sur un avis du produit. Review met à jour `reviews.rating` et `reviews.rating_count` lors des changements de publication et préserve les champs déjà gérés par une autre source.

## Déploiement et distribution

Le déploiement Next.js utilise Cloudflare Workers, D1 et Email Service. Les données d’une boutique sont lues et écrites dans le périmètre authentifié par Shopify. Les produits sont chargés via l’accès direct à l’API Admin dans Shopify. Le proxy de boutique sert les avis publiés, leurs réponses et leurs photos.

Pour une distribution publique, créer une application Shopify distincte avec ses propres identifiants, son Worker et une base D1 vide. Sélectionner **Public distribution** dans le Dev Dashboard de cette application et suivre la procédure du Shopify App Store. Les modèles couvrent le proxy de boutique et les webhooks de confidentialité. Vérifier l’installation et les webhooks sur des boutiques de développement avant la soumission.

1. Renseigner `review.config.json` avec les identifiants de l’application, l’adresse HTTPS du Worker, la base D1 et une adresse d’envoi autorisée par Cloudflare Email Service. Lancer `npm run configure`. Pour régénérer des fichiers existants, vérifier d’abord les valeurs, dont l’identifiant de l’extension si Shopify l’a déjà attribué, puis lancer `npm run configure -- --overwrite`.
2. Enregistrer `SHOPIFY_API_SECRET` dans Cloudflare avec `npx wrangler secret put SHOPIFY_API_SECRET`.
3. Appliquer les migrations à la base de l’environnement avec `npx wrangler d1 migrations apply DB --remote`.
4. Déployer le Worker avec `npm run deploy`, puis l’extension avec `shopify app deploy --allow-updates`.

## Configuration privée

Le dépôt contient le fichier d’exemple et les modèles Shopify et Cloudflare avec des valeurs fictives. Chaque déploiement utilise son propre fichier `review.config.json`. Git ignore ce fichier, les fichiers générés et les fichiers de secrets locaux. Les secrets restent dans Cloudflare ou dans `.dev.vars` pour le développement local. Les réglages, les avis et les photos sont enregistrés par boutique dans la base D1 du déploiement.

## Test du parcours marchand

Dans un environnement de test isolé utilisant les modèles, définir le secret fictif `SHOPIFY_API_SECRET=local-fixture-secret`, compiler avec `npx opennextjs-cloudflare build` et lancer `npx wrangler dev --port 8788`. Dans un autre terminal, lancer `node tests/merchant-workspace.mjs`. Le test crée deux boutiques fictives et vérifie la séparation des données, la modération, les réponses et la publication des photos.
