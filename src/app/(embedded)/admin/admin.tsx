"use client";

import type {} from "@shopify/polaris-types";
import { useState } from "react";
import type { ReviewQueue } from "@/lib/reviews";
import { Analytics } from "./analytics";
import { Customers, Products } from "./directories";
import { Inbox } from "./inbox";
import { Settings } from "./settings";

const sections = [
  ["analytics", "Vue d’ensemble"],
  ["inbox", "Avis"],
  ["customers", "Clients"],
  ["products", "Produits"],
  ["settings", "Paramètres"],
] as const;

type Section = typeof sections[number][0];
export type InboxSelection = { product?: { id: string; title: string }; customer?: { id: string; title: string }; queue?: ReviewQueue };

export function Admin({ version }: { version: string }) {
  const [section, setSection] = useState<Section>("analytics");
  const [selection, setSelection] = useState<InboxSelection>({});
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  function openInbox(next: InboxSelection = {}) {
    setSelection(next);
    setSection("inbox");
  }

  return <s-page heading="Review" inlineSize="large">
    <s-button slot="secondary-actions" onClick={refresh}>Actualiser</s-button>
    <s-stack gap="base">
      <nav aria-label="Navigation Review">
        <s-stack direction="inline" gap="small">
          {sections.map(([id, label]) => <s-button key={id} variant={section === id ? "primary" : "tertiary"}
            onClick={() => id === "inbox" ? openInbox() : setSection(id)}>{label}</s-button>)}
        </s-stack>
      </nav>
      {section === "analytics" && <Analytics revision={revision} openInbox={openInbox} />}
      {section === "inbox" && <Inbox key={JSON.stringify(selection)} initial={selection} revision={revision} onChange={refresh} />}
      {section === "customers" && <Customers revision={revision} openInbox={openInbox} />}
      {section === "products" && <Products revision={revision} openInbox={openInbox} />}
      {section === "settings" && <Settings revision={revision} version={version} />}
    </s-stack>
  </s-page>;
}
