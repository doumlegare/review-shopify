import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();

const config: NextConfig = {
  poweredByHeader: false,
  // Shopify app proxies append a trailing slash before forwarding requests.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors https://admin.shopify.com https://*.myshopify.com" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
};

export default config;
