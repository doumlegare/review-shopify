import { createHmac, timingSafeEqual } from "node:crypto";
import { jwtVerify } from "jose";

export const isShop = (shop: string) => /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop);
export const isProduct = (id: string) => /^[1-9]\d{0,19}$/.test(id);
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value);

export async function adminShop(request: Request, env: Pick<Cloudflare.Env, "SHOPIFY_API_KEY" | "SHOPIFY_API_SECRET">) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token || !env.SHOPIFY_API_SECRET || !env.SHOPIFY_API_KEY) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(env.SHOPIFY_API_SECRET), {
      algorithms: ["HS256"],
      audience: env.SHOPIFY_API_KEY,
      requiredClaims: ["iss", "dest", "sub", "exp", "nbf"],
      clockTolerance: 5,
    });
    const destination = new URL(String(payload.dest));
    const shop = destination.hostname;
    if (destination.origin !== "https://" + shop || !isShop(shop) ||
      payload.iss !== destination.origin + "/admin") return null;
    return shop;
  } catch {
    return null;
  }
}

export function hmac(secret: string, message: string | Uint8Array) {
  return createHmac("sha256", secret).update(message).digest();
}

function safeEqual(expected: Uint8Array, actual: Uint8Array) {
  return expected.byteLength === actual.byteLength && timingSafeEqual(expected, actual);
}

export function proxyShop(url: URL, secret: string) {
  const values = url.searchParams;
  const signature = values.get("signature") ?? "";
  const shop = values.get("shop") ?? "";
  const timestamp = values.get("timestamp") ?? "";
  if (!secret || !/^[0-9a-f]{64}$/.test(signature) || !isShop(shop) ||
    !/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
    ["shop", "timestamp", "signature"].some((key) => values.getAll(key).length !== 1)) return null;
  const message = [...new Set(values.keys())].filter((key) => key !== "signature")
    .map((key) => key + "=" + values.getAll(key).join(",")).sort().join("");
  return safeEqual(hmac(secret, message), Buffer.from(signature, "hex")) ? shop : null;
}

export function validWebhook(secret: string, raw: Uint8Array, signature: string | null) {
  return !!secret && !!signature && safeEqual(hmac(secret, raw), Buffer.from(signature, "base64"));
}
