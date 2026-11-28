import { QRCodeSVG } from "qrcode.react";
import { useParams } from "react-router-dom";
import { Button, Card, LinkButton, Loader, PageHead, useApi, useToast } from "../components/ui";
import { fmt } from "../utils";

export default function Share() {
  const { id } = useParams();
  const toast = useToast();
  const { data: c } = useApi(`/collectes/${id}`);
  if (!c) return <Loader />;
  const msg = `Rejoins la collecte « ${c.title} » sur Kolekt (objectif ${fmt(c.goal)}). Paie ta part par mobile money ici : ${c.share_url}`;
  const copy = async () => {
    await navigator.clipboard.writeText(c.share_url);
    toast("Lien copié");
  };
  return (
    <div className="page narrow">
      <PageHead kicker="Collecte créée" title="Maintenant, invite tes proches" tone="mint" />
      <Card className="share-card">
        <div className="qr-frame">
          <QRCodeSVG value={c.share_url} size={196} fgColor="#2B1B3F" bgColor="transparent" level="M" />
        </div>
        <p className="muted">Scanne ou partage le lien</p>
        <button className="share-link" onClick={copy} title="Copier">
          <span>{c.share_url.replace(/^https?:\/\//, "")}</span>
          <b>Copier</b>
        </button>
        <a className="btn btn-whatsapp block" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
          Partager sur WhatsApp
        </a>
        {navigator.share && <Button variant="ghost" className="block" onClick={() => navigator.share({ title: c.title, text: msg, url: c.share_url })}>Autres applications…</Button>}
        <LinkButton variant="ghost" className="block" to={`/collectes/${c.id}`}>Aller au tableau de bord</LinkButton>
      </Card>
    </div>
  );
}
