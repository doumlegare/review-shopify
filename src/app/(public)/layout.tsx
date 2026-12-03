import "../styles.css";

export const metadata = { title: "Review | Avis produits" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="fr" suppressHydrationWarning><body>{children}</body></html>;
}
