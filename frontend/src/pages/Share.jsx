import { QRCodeSVG } from "qrcode.react";
import { useParams } from "react-router-dom";
import { Button, Card, LinkButton, Loader, PageHead, useApi, useToast } from "../components/ui";
import { fmt, publicLink } from "../utils";

export default function Share() {
  const { id } = useParams();
  const toast = useToast();
  const { data: c } = useApi(`/collectes/${id}`);
  if (!c) return <Loader />;
  const link = publicLink(c.share_url);
  const msg = `Rejoins la collecte « ${c.title} » sur Kolekt (objectif ${fmt(c.goal)}). Paie ta part par mobile money ici : ${link}`;
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    toast("Lien copié");
  };
  return (
    <div className="page narrow">
      <PageHead kicker="Collecte créée" title="Maintenant, invite tes proches" tone="mint" />
      <Card className="share-card">
        <div className="qr-frame">
          <QRCodeSVG value={link} size={196} fgColor="#173C35" bgColor="transparent" level="M" />
        </div>
        <p className="muted">Scanne ou partage le lien</p>
        <button className="share-link" onClick={copy} title="Copier">
          <span>{link.replace(/^https?:\/\//, "")}</span>
          <b>Copier</b>
        </button>
        <a className="btn btn-whatsapp block" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
          Partager sur WhatsApp
        </a>
        {navigator.share && <Button variant="ghost" className="block" onClick={() => navigator.share({ title: c.title, text: msg, url: link })}>Autres applications…</Button>}
        <LinkButton variant="ghost" className="block" to={`/collectes/${c.id}`}>Aller au tableau de bord</LinkButton>
      </Card>
    </div>
  );
}
