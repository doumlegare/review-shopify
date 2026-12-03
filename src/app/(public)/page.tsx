import Link from "next/link";
import { Card } from "@/components/ui/card";

export default function Home() {
  return <main className="grid min-h-screen place-items-center bg-stone-100 px-5 py-16 text-stone-900">
    <Card className="w-full max-w-lg box-border">
      <span className="text-amber-700" aria-hidden="true">★★★★★</span>
      <h1 className="m-0 text-4xl font-semibold tracking-tight">Review</h1>
      <p className="m-0 leading-7 text-stone-600">Recueillez les avis sur vos produits et modérez-les directement dans votre administration Shopify.</p>
      <p className="m-0 text-sm text-stone-600">Ouvrez Review depuis le menu Applications de votre boutique Shopify.</p>
      <Link className="w-fit text-sm text-stone-700" href="/privacy">Confidentialité</Link>
    </Card>
  </main>;
}
