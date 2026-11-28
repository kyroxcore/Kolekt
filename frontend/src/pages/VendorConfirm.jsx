import { useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { Logo } from "../components/Layout";
import { Button, ErrorBox, Loader, useApi } from "../components/ui";
import { fmt } from "../utils";

export default function VendorConfirm() {
  const { token } = useParams();
  const { data, error, setData } = useApi(`/public/prestataire/${token}`);
  const [busy, setBusy] = useState(false);
  if (error) return <div className="public"><ErrorBox error={error} /></div>;
  if (!data) return <Loader />;
  const confirm = async () => {
    setBusy(true);
    try {
      setData(await api(`/public/prestataire/${token}`, { method: "POST" }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="public">
      <Logo />
      <div className="public-card center">
        <div className="kicker">Espace prestataire</div>
        <h1>{data.service}</h1>
        <p className="muted">{data.holder_name}, pour {data.collecte}</p>
        <div className="money-xl dark">{fmt(data.amount)}</div>
        <p className="muted">Réf. {data.reference}</p>
        <p className="note"><span className="test-badge">Mode test</span> Transfert simulé : aucun argent réel n'a été envoyé.</p>
        {data.status === "confirmed" ? (
          <div className="status-pill ok">Merci, réception confirmée</div>
        ) : (
          <Button loading={busy} className="block" onClick={confirm}>Je confirme avoir reçu le paiement</Button>
        )}
      </div>
    </div>
  );
}
