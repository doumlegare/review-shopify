import { existsSync, readFileSync, writeFileSync } from "node:fs";

const project = new URL("../", import.meta.url);
const read = (file) => readFileSync(new URL(file, project), "utf8");

function field(label, value, pattern) {
  if (typeof value !== "string" || !pattern.test(value)) {
    throw new Error("Valeur invalide dans review.config.json · " + label);
  }
  return value;
}

function configure() {
  const { shopify, cloudflare } = JSON.parse(read("review.config.json"));
  const slug = /^[a-z0-9][a-z0-9-]{0,62}$/;
  const clientId = field("shopify.clientId", shopify?.clientId, slug);
  const appHandle = field("shopify.appHandle", shopify?.appHandle, slug);
  const extensionUid = field("shopify.extensionUid", shopify?.extensionUid, /^[a-z0-9-]{0,100}$/);
  const accountId = field("cloudflare.accountId", cloudflare?.accountId, /^(?:[a-f0-9]{32})?$/);
  const workerName = field("cloudflare.workerName", cloudflare?.workerName, slug);
  const databaseName = field("cloudflare.databaseName", cloudflare?.databaseName, /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/);
  const databaseId = field("cloudflare.databaseId", cloudflare?.databaseId, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
  const emailFrom = field("cloudflare.emailFrom", cloudflare?.emailFrom, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);

  const address = new URL(cloudflare?.workerUrl);
  if (address.protocol !== "https:" || address.username || address.password ||
      address.pathname !== "/" || address.search || address.hash) {
    throw new Error("Utilisez une adresse HTTPS sans chemin dans cloudflare.workerUrl.");
  }

  const app = read("config/examples/shopify.app.toml")
    .replace("replace-with-your-app-client-id", clientId)
    .replace("replace-with-your-unique-app-handle", appHandle)
    .replaceAll("https://review.example.com", address.origin);
  let extension = read("config/examples/shopify.extension.toml").trimEnd() + "\n";
  if (extensionUid) extension += 'uid = "' + extensionUid + '"\n';

  const worker = JSON.parse(read("config/examples/wrangler.jsonc"));
  worker.name = workerName;
  if (accountId) worker.account_id = accountId;
  Object.assign(worker.d1_databases[0], { database_name: databaseName, database_id: databaseId });
  Object.assign(worker.vars, { SHOPIFY_API_KEY: clientId, EMAIL_FROM: emailFrom });

  const files = {
    "shopify.app.toml": app,
    "extensions/review-products/shopify.extension.toml": extension,
    "wrangler.jsonc": JSON.stringify(worker, null, 2) + "\n",
  };
  const targets = Object.keys(files).map((file) => new URL(file, project));
  if (!process.argv.includes("--overwrite") && targets.some((target) => existsSync(target))) {
    throw new Error("Des fichiers de configuration existent déjà. Vérifiez-les avant de relancer avec --overwrite.");
  }
  for (const [file, contents] of Object.entries(files)) writeFileSync(new URL(file, project), contents);
  console.log("Configuration Shopify et Cloudflare générée.");
}

try {
  configure();
} catch (error) {
  console.error(error instanceof Error && error.code === "ENOENT" ?
    "Copiez review.config.example.json vers review.config.json avant de lancer la commande." :
    error instanceof SyntaxError || error instanceof TypeError ? "Vérifiez le format de review.config.json." : error.message);
  process.exitCode = 1;
}
