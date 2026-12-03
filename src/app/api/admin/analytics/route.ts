import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminShop } from "@/lib/auth";
import { json } from "@/lib/http";

const dayMs = 86_400_000;

export async function GET(request: Request) {
  const { env } = getCloudflareContext();
  const shop = await adminShop(request, env);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const days = Number(new URL(request.url).searchParams.get("days") ?? "30");
  if (![7, 30, 90].includes(days)) return json({ error: "invalid" }, 400);
  const today = Math.floor(Date.now() / dayMs) * dayMs;
  const start = today - (days - 1) * dayMs;
  const range = `FROM reviews r JOIN shops s ON s.shop = r.shop AND s.active = 1
    WHERE r.shop = ? AND r.created_at >= ? AND r.created_at < ?`;
  const bounds = [shop, start, today + dayMs];
  const [overview, distribution, trend] = await env.DB.batch<Record<string, string | number | null>>([
    env.DB.prepare(`SELECT count(*) AS total, avg(rating) AS average,
      count(CASE WHEN status = 'published' THEN 1 END) AS published,
      count(CASE WHEN status = 'published' AND reply IS NOT NULL THEN 1 END) AS replied,
      count(DISTINCT CASE WHEN author != '' THEN email END) AS authors ${range}`).bind(...bounds),
    env.DB.prepare(`SELECT rating, count(*) AS count ${range} GROUP BY rating ORDER BY rating`).bind(...bounds),
    env.DB.prepare(`SELECT date(created_at / 1000, 'unixepoch') AS date, count(*) AS count ${range}
      GROUP BY 1 ORDER BY 1`).bind(...bounds),
  ]);
  const perDay = new Map(trend.results.map(({ date, count }) => [String(date), Number(count)]));
  return json({
    ...overview.results[0],
    distribution: distribution.results,
    trend: Array.from({ length: days }, (_, index) => {
      const date = new Date(start + index * dayMs).toISOString().slice(0, 10);
      return { date, count: perDay.get(date) ?? 0 };
    }),
  });
}
