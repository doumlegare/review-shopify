"use client";

import type {} from "@shopify/polaris-types";
import { useState } from "react";
import type { AdminData, ReviewAnalytics } from "@/lib/reviews";
import type { InboxSelection } from "./admin";
import { displayAverage, useApi } from "./data";

export function Analytics({ revision, openInbox }: { revision: number; openInbox: (selection: InboxSelection) => void }) {
  const [days, setDays] = useState("30");
  const result = useApi<ReviewAnalytics>("/analytics?days=" + days, revision);
  const queues = useApi<Pick<AdminData, "counts">>("?state=all&page=0&summary=1", revision);
  const data = result?.value;

  return <s-section heading="Vue d’ensemble">
    <s-stack gap="base">
      <s-select label="Période des statistiques (UTC)" value={days} onChange={(event) => setDays(event.currentTarget.value)}>
        <s-option value="7">7 derniers jours</s-option>
        <s-option value="30">30 derniers jours</s-option>
        <s-option value="90">90 derniers jours</s-option>
      </s-select>
      {!result && <s-spinner accessibilityLabel="Chargement des statistiques" />}
      {result?.error && <s-banner tone="critical">{result.error}</s-banner>}
      {data && <div className="review-metrics">
        <Metric label="Avis reçus" value={data.total} />
        <Metric label="Note moyenne des avis reçus" value={displayAverage(data.average)} />
        <Metric label="Avis publiés" value={data.published} />
        <Metric label="Auteurs distincts" value={data.authors} />
        <Metric label="Avis avec réponse publique" value={data.replied} />
      </div>}
      {queues?.value && <s-stack direction="inline" gap="small">
        <s-button variant="secondary" onClick={() => openInbox({ queue: "unread" })}>Non lus ({queues.value.counts.unread})</s-button>
        <s-button variant="secondary" onClick={() => openInbox({ queue: "unanswered" })}>À répondre ({queues.value.counts.unanswered})</s-button>
        <s-button variant="secondary" onClick={() => openInbox({ queue: "flagged" })}>Signalés ({queues.value.counts.flagged})</s-button>
      </s-stack>}
      {data && (data.total ? <div className="review-charts">
        <s-box padding="base" border="base" borderRadius="base">
          <s-stack gap="small">
            <s-heading>Répartition par note</s-heading>
            {[5, 4, 3, 2, 1].map((rating) => {
              const count = data.distribution.find((item) => item.rating === rating)?.count ?? 0;
              return <div className="review-meter" key={rating}>
                <span>{rating} ★</span>
                <meter min={0} max={data.total} value={count} aria-label={count + " avis sur " + data.total} />
                <span>{count}</span>
              </div>;
            })}
          </s-stack>
        </s-box>
        <Trend data={data.trend} />
      </div> : <s-paragraph>Aucun avis reçu pendant cette période.</s-paragraph>)}
    </s-stack>
  </s-section>;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <s-box padding="base" border="base" borderRadius="base">
    <div className="review-metric">{value}</div>
    <s-text>{label}</s-text>
  </s-box>;
}

function Trend({ data }: { data: ReviewAnalytics["trend"] }) {
  const max = Math.max(1, ...data.map(({ count }) => count));
  return <s-box padding="base" border="base" borderRadius="base">
    <s-stack gap="small">
      <s-heading>Avis reçus par jour</s-heading>
      <div className="review-trend" aria-hidden="true">
        {data.map(({ date, count }) => <div key={date} title={date + " · " + count + " avis"}
          style={{ height: Math.max(count ? 4 : 1, count / max * 100) + "%" }} />)}
      </div>
      <div className="review-trend-range"><span>{data.at(0)?.date}</span><span>{data.at(-1)?.date}</span></div>
      <details>
        <summary>Données par jour</summary>
        <table className="review-data-table"><thead><tr><th scope="col">Date</th><th scope="col">Avis</th></tr></thead>
          <tbody>{data.map(({ date, count }) => <tr key={date}><td>{date}</td><td>{count}</td></tr>)}</tbody>
        </table>
      </details>
    </s-stack>
  </s-box>;
}
