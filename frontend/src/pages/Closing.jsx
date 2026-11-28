import { AiSource } from "./CollecteView";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, download } from "../api";
import { CelebrationScene } from "../components/Illustrations";
import { AiNote, Button, Card, ErrorBox, LinkButton, Loader, Modal, PageHead, Stat, Tag, useApi, useToast } from "../components/ui";
import { dateFr, fmt, short } from "../utils";

const SURPLUS = [
  { value: "refund", label: "Rembourser", desc: "Chaque contributeur récupère sa part du surplus." },
  { value: "carry", label: "Reporter", desc: "Le surplus est gardé pour une prochaine collecte du groupe." },
  { value: "donate", label: "Faire un don", desc: "Le surplus est offert (ex. aux mariés ou à la famille)." },
];

export default function Closing() {
  const { id } = useParams();
  const toast = useToast();
  const { data: c, reload, setData } = useApi(`/collectes/${id}`);
  const [summary, setSummary] = useState(null);
  const [thanks, setThanks] = useState("");
  const [loadingAi, setLoadingAi] = useState(false);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const closed = c?.status === "closed";
  useEffect(() => {
    if (!c) return;
    api(`/collectes/${id}/ai/summary`, { method: "POST" }).then(setSummary);
    if (closed && !thanks) genThanks();
  }, [c?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const genThanks = async () => {
    setLoadingAi(true);
    try {
      setThanks((await api(`/collectes/${id}/ai/thanks`, { method: "POST" })).text);
    } finally {
      setLoadingAi(false);
    }
  };
  if (!c) return <Loader />;
  const isOrg = c.me.role === "organizer";
  const surplus = c.stats.available;
  const paidVendors = c.vendors.filter((v) => v.paid > 0);

  const close = async () => {
    setBusy(true);
    setError(null);
    try {
      setData(await api(`/collectes/${id}/close`, { method: "POST" }));
      setModal(null);
      toast("Collecte clôturée et archivée");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const chooseSurplus = async (action) => {
    setData(await api(`/collectes/${id}/surplus`, { method: "POST", body: { action } }));
    setModal(null);
    toast("Décision enregistrée et annoncée aux membres");
  };
  const sendThanks = async () => {
    setBusy(true);
    try {
      const r = await api(`/collectes/${id}/thanks`, { method: "POST", body: { text: thanks } });
      toast(`Remerciements envoyés à ${r.sent} contributeur(s)`);
      reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page narrow">
      <PageHead title="Bilan de la collecte" back={`/collectes/${id}`} />
      <Card>
        <div className="stats-row closing-stats">
          <Stat label="Collecté" value={fmt(c.stats.collected)} tone="plum" />
          <Stat label="Payé" value={fmt(c.stats.paid_out)} tone="mint" />
          <Stat label="Surplus" value={fmt(surplus)} tone="coral" />
        </div>
        <ul className="ledger">
          {paidVendors.length === 0 && <li className="muted">Aucun prestataire payé.</li>}
          {c.vendors.map((v) => (
            <li key={v.id}>
              <span className={`dot ${v.state === "paid" ? "ok" : v.paid ? "wait" : "no"}`} />
              <span className="grow"><b>{v.service}</b><small>{v.holder_name}</small></span>
              <b>{fmt(v.paid)}</b>
            </li>
          ))}
        </ul>
      </Card>
      <AiNote title="Résumé de la trésorerie">
        <p>{summary?.text || "…"}</p>
        {summary && <AiSource ai={summary.ai} />}
        {closed && surplus > 0 && !c.surplus_action && <p><b>Surplus {fmt(surplus)} — que faire ?</b></p>}
      </AiNote>

      {!closed && isOrg && (
        <Card className="stack">
          <p>Clôturer archive la collecte : plus aucune contribution ni paiement ne sera possible.</p>
          {c.payouts.some((p) => p.status === "pending") && <div className="error-box">Des paiements attendent encore une validation.</div>}
          <Button variant="plum" onClick={() => setModal("close")}>Clôturer la collecte</Button>
        </Card>
      )}

      {closed && (
        <>
          {surplus > 0 && (
            <Card className="row-between">
              <span>Surplus : {c.surplus_action ? <Tag tone="mint">{SURPLUS.find((s) => s.value === c.surplus_action)?.label}</Tag> : <Tag tone="sun">À décider</Tag>}</span>
              {isOrg && <Button variant="ghost" onClick={() => setModal("surplus")}>Gérer le surplus</Button>}
            </Card>
          )}
          <section className="thanks">
            <CelebrationScene className="thanks-illu" />
            <div className="kicker">Terminé</div>
            <h2>Merci à tous</h2>
            <p className="muted">Collecte clôturée et archivée le {dateFr(c.closed_at)}. Tout est payé et tracé.</p>
            {isOrg && (
              <AiNote title="Message de remerciement" loading={loadingAi} onRefresh={genThanks}>
                <textarea rows={3} value={thanks} onChange={(e) => setThanks(e.target.value)} />
              </AiNote>
            )}
            {isOrg && (
              <Button loading={busy} className="block" onClick={sendThanks} disabled={!thanks}>
                {c.thanks_sent_at ? "Renvoyer les remerciements" : "Envoyer les remerciements"}
              </Button>
            )}
            {c.thanks_sent_at && <p className="note center">Envoyés le {dateFr(c.thanks_sent_at)}.</p>}
            <Button variant="ghost" className="block" onClick={() => download(`/collectes/${id}/report.pdf`, `rapport-${c.slug}.pdf`)}>
              Télécharger le rapport PDF
            </Button>
            <LinkButton variant="ghost" className="block" to="/archives">Voir les archives</LinkButton>
          </section>
        </>
      )}

      <Modal open={modal === "close"} onClose={() => setModal(null)} title="Clôturer ?"
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Annuler</Button><Button variant="plum" loading={busy} onClick={close}>Oui, clôturer</Button></>}>
        <p>{fmt(c.stats.collected)} collectés, {fmt(c.stats.paid_out)} payés aux prestataires. Il restera {fmt(surplus)} de surplus à attribuer.</p>
        <ErrorBox error={error} />
      </Modal>
      <Modal open={modal === "surplus"} onClose={() => setModal(null)} title={`Surplus de ${fmt(surplus)}`}>
        <div className="radio-cards">
          {SURPLUS.map((s) => (
            <button key={s.value} type="button" className={c.surplus_action === s.value ? "on" : ""} onClick={() => chooseSurplus(s.value)}>
              <i />
              <span><b>{s.label}</b><small>{s.desc}</small></span>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
