import Link from "next/link";
import { Card } from "@/components/ui/card";

export default function Privacy() {
  return <main className="mx-auto max-w-3xl bg-stone-100 p-6 sm:p-12">
    <Card>
      <Link href="/">Review</Link>
      <h1 className="m-0 text-3xl">Confidentialité · Privacy</h1>
      <section lang="fr">
        <h2>Avis produits</h2>
        <p>Review, exploité par DWebTech, enregistre le nom d’affichage, le courriel, la note, le commentaire, la langue, le produit et la date de soumission. Un identifiant dérivé de l’adresse IP limite les soumissions abusives. Le marchand configure le destinataire des alertes. Cloudflare héberge Review et achemine ses courriels.</p>
        <p>Le nom d’affichage, la note et le commentaire sont visibles après publication par le marchand, avec sa réponse s’il en publie une. Le courriel de l’auteur sert à confirmer la réception et à traiter ses demandes d’accès ou de suppression. Adressez ces demandes à la boutique où vous avez déposé votre avis. Les données de la boutique sont effacées suivant le processus de suppression de Shopify.</p>
        <p>Vous pouvez joindre des photos à un avis. Review retire leurs métadonnées et conserve les images pour la modération. Les photos deviennent visibles si le marchand publie l’avis et sont supprimées lors d’une demande de suppression traitée par Shopify.</p>
        <p>Pour joindre DWebTech au sujet de Review, <a href="https://dwebtech.ca">consultez le site de DWebTech</a>.</p>
      </section>
      <section lang="en">
        <h2>Product reviews</h2>
        <p>Review, operated by DWebTech, stores the display name, email address, rating, comment, language, product, and submission date. An identifier derived from the IP address helps limit abusive submissions. The merchant sets the alert recipient. Cloudflare hosts Review and delivers its email.</p>
        <p>The display name, rating, and comment are visible after the merchant publishes the review, along with any reply they choose to publish. The author’s email is used to acknowledge receipt and process access or deletion requests. Contact the store where you submitted the review to make a request. Store data is erased through Shopify’s deletion process.</p>
        <p>You can attach photos to a review. Review strips image metadata and stores the images for moderation. Photos become visible when the merchant publishes the review and are deleted when Shopify processes a deletion request.</p>
        <p>To contact DWebTech about Review, <a href="https://dwebtech.ca">visit the DWebTech website</a>.</p>
      </section>
    </Card>
  </main>;
}
