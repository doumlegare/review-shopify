# Review

[Français](README.md) · **English**

Review collects product reviews in Shopify. The merchant dashboard shows read and unread reviews, published reviews awaiting a reply, flagged reviews, catalog products, and reviewers. It also reports review volume, average rating, and trends over 7, 30, or 90 days.

Flags and read status are shared by the store team. Published replies appear below their reviews in the product page block. The Customers directory groups reviewers by the email address they provide when submitting a review. It works without access to the Shopify customer directory.

## Run locally

1. Install Node.js 24 and run `npm ci`.
2. Copy [`review.config.example.json`](review.config.example.json) to `review.config.json` and run `npm run configure`. The example values are sufficient for a local test database.
3. Set `SHOPIFY_API_SECRET` in a local `.dev.vars` file if needed for testing.
4. Apply the migrations with `npx wrangler d1 migrations apply DB --local`.
5. Run `npm run dev` for Next.js or `npm run preview` for the Worker runtime.
6. Run `npm run types` to check the code and `shopify app build` to check the extension once the project is linked to a Shopify app.

## Set up a store

1. Open Review under **Apps**, go to **Paramètres** (Settings), and save the notification email address.
2. Go to **Online Store → Themes → Customize**. Open a product template and add **Review · Product reviews** from the app blocks. Choose the layout and star color in the block settings. Reviewers can attach up to three optional JPG, PNG, or WebP photos. Review resizes the images and removes their metadata. The store team can view the photos in the review inbox before publishing.
3. Submit and publish a test review to check the block, the merchant reply, and both email notifications.
4. To display ratings in native theme components, select **Synchroniser les étoiles Shopify** (Sync Shopify star ratings) on a product review. Review updates `reviews.rating` and `reviews.rating_count` when publication status changes and preserves fields managed by another source.

## Deployment and distribution

The Next.js deployment uses Cloudflare Workers, D1, and Email Service. Shopify authentication scopes reads and writes to the selected store. Product data comes from the Shopify Admin API through direct API access. The storefront app proxy serves published reviews, replies, and photos.

For Shopify App Store distribution, create a separate Shopify app with its own credentials, Worker, and empty D1 database. Select **Public distribution** in the Shopify Dev Dashboard and follow the App Store submission process. The templates cover the app proxy and privacy webhooks. Test installation and webhooks on development stores before submission.

1. Fill in `review.config.json` with the application identifiers, the Worker's HTTPS address, the D1 database, and a sender address authorized for Cloudflare Email Service. Run `npm run configure`. To regenerate existing files, verify the values first, including the extension UID if Shopify has assigned one, and then run `npm run configure -- --overwrite`.
2. Store `SHOPIFY_API_SECRET` in Cloudflare with `npx wrangler secret put SHOPIFY_API_SECRET`.
3. Apply the environment's database migrations with `npx wrangler d1 migrations apply DB --remote`.
4. Deploy the Worker with `npm run deploy`, then deploy the extension with `shopify app deploy --allow-updates`.

## Private configuration

The repository includes the example file and the Shopify and Cloudflare templates with placeholder values. Each deployment uses its own `review.config.json`. Git ignores this file, the generated files, and local secret files. Secrets are stored in Cloudflare or in `.dev.vars` for local development. Settings, reviews, and photos are stored per shop in the deployment's D1 database.

## Test the merchant workflow

In an isolated test environment using the templates, set the sample secret `SHOPIFY_API_SECRET=local-fixture-secret`, build with `npx opennextjs-cloudflare build`, and start `npx wrangler dev --port 8788`. In another terminal, run `node tests/merchant-workspace.mjs`. The test creates two fictional stores and checks data isolation, moderation, public replies, and photo publication.
