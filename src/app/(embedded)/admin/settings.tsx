"use client";

import type {} from "@shopify/polaris-types";
import Link from "next/link";
import { useState } from "react";
import type { AdminData } from "@/lib/reviews";
import { update, useApi } from "./data";
import { PrivacyRequests } from "./privacy-requests";

export function Settings({ revision, version }: { revision: number; version: string }) {
  const result = useApi<Pick<AdminData, "adminEmail">>("?summary=1", revision);
  return <>
    <s-section heading="Courriels de notification">
      {!result && <s-spinner accessibilityLabel="Chargement des paramètres" />}
      {result?.error && <s-banner tone="critical">{result.error}</s-banner>}
      {result?.value && <EmailSettings key={result.value.adminEmail} initial={result.value.adminEmail} />}
    </s-section>
    <s-section heading="Ajouter le bloc au thème">
      <s-paragraph>Dans Boutique en ligne → Thèmes → Personnaliser, ouvrez un modèle de produit, ajoutez le bloc Review depuis Applications, puis enregistrez.</s-paragraph>
    </s-section>
    <PrivacyRequests />
    <footer>
      <s-stack direction="inline" gap="base" alignItems="center">
        <s-text color="subdued">Version de Review {version}</s-text>
        <s-text><Link href="/privacy" target="_blank" rel="noreferrer">Confidentialité</Link></s-text>
      </s-stack>
    </footer>
  </>;
}

function EmailSettings({ initial }: { initial: string }) {
  const [email, setEmail] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function save() {
    setBusy(true);
    try {
      await update({ action: "settings", email });
      setMessage({ text: "Destinataire enregistré." });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "L’enregistrement a échoué.", error: true });
    } finally {
      setBusy(false);
    }
  }

  return <s-stack gap="base">
    {message && <s-banner tone={message.error ? "critical" : "success"}>{message.text}</s-banner>}
    <s-paragraph>Le destinataire reçoit les alertes de cette boutique. Chaque auteur reçoit une confirmation à l’adresse fournie.</s-paragraph>
    <s-email-field label="Courriel de l’administrateur" value={email} required
      onInput={(event) => setEmail(event.currentTarget.value)} />
    <s-button disabled={busy || !email} onClick={save}>Enregistrer</s-button>
  </s-stack>;
}
