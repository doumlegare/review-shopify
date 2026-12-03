export {};

declare global {
  interface CloudflareEnv extends Omit<Cloudflare.Env, "ASSETS"> {}
}
