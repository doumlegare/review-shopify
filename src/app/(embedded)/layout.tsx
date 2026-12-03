import { getCloudflareContext } from "@opennextjs/cloudflare";
import "../styles.css";

export const metadata = { title: "Review | Avis produits" };
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { env } = getCloudflareContext();
  return <html lang="fr" suppressHydrationWarning>
    <head>
      <meta name="shopify-api-key" content={env.SHOPIFY_API_KEY} />
      <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js" />
      <script src="https://cdn.shopify.com/shopifycloud/polaris-2.js" />
    </head>
    <body>{children}</body>
  </html>;
}
