"use client";

import type {} from "@shopify/polaris-types";
import { useState } from "react";

export function PrivacyRequests() {
  const [entries, setEntries] = useState<{ request_id: string; created_at: number }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handle(id?: string) {
    setFailed(false);
    setBusy(true);
    try {
      const response = await fetch("/api/privacy" + (id ? "?id=" + id : ""));
      if (!response.ok) throw new Error("Export failed");
      if (id) {
        const data = await response.json() as { reviews: ({ photo_ids: string | null } & Record<string, unknown>)[] };
        const reviews = [];
        for (const { photo_ids, ...review } of data.reviews) {
          const photos = [];
          for (const photo of photo_ids?.split(",") ?? []) {
            const image = await fetch("/api/admin?photo=" + photo);
            if (!image.ok) throw new Error("Photo export failed");
            const bytes = new Uint8Array(await image.arrayBuffer());
            const contents = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
            photos.push({ filename: photo + ".jpg", encoding: "base64", contents });
          }
          reviews.push({ ...review, photos });
        }
        const url = URL.createObjectURL(new Blob([JSON.stringify({ ...data, reviews }, null, 2)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "review-demande-" + id + ".json";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        setEntries(await response.json());
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <s-section heading="Demandes de confidentialité">
    <s-stack gap="small">
      <s-paragraph>Téléchargez les données demandées dans Shopify pour les transmettre à leur propriétaire.</s-paragraph>
      <s-button disabled={busy} onClick={() => handle()}>Afficher les demandes d’accès</s-button>
      {failed && <s-banner tone="critical">Impossible de récupérer les données. Réessayez.</s-banner>}
      {entries?.length === 0 && <s-paragraph>Aucune demande d’accès récente.</s-paragraph>}
      {entries?.map((entry) => <s-button key={entry.request_id} disabled={busy}
        onClick={() => handle(entry.request_id)}>Télécharger la demande {entry.request_id}</s-button>)}
    </s-stack>
  </s-section>;
}
