// OpenNext produces this module during the Cloudflare build.
// @ts-ignore Generated deployment asset.
import openNext from "./.open-next/worker.js";
import { deliverNotifications } from "./src/lib/mail";

export default {
  fetch: openNext.fetch,
  async scheduled(_controller, env) {
    await deliverNotifications(env);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
