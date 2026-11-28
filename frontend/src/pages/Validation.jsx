import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Avatar, Button, Card, ErrorBox, Loader, PageHead, PinDialog, Tag, useApi, useToast } from "../components/ui";
import { dateFr, fmt, opLabel, timeFr, phoneFr } from "../utils";
import { PAYOUT_STATE } from "./CollecteView";

const DECISION = { approve: { label: "Approuvé", tone: "mint", dot: "ok" }, reject: { label: "Refusé", tone: "coral", dot: "no" } };

export default function Validation() {
  const { pid } = useParams();
  const toast = useToast();
  const { data: p, error, reload, setData } = useApi(`/payouts/${pid}`, { poll: 4000 });
  const [busy, setBusy] = useState(null);
  const [askPin, setAskPin] = useState(false);
  if (error) return <ErrorBox error={error} />;
  if (!p) return <Loader />;

  const approveWithPin = async (pin) => {
    setData(await api(`/payouts/${pid}/decide`, { method: "POST", body: { decision: "approve", pin } }));
    setAskPin(false);
    toast("Approbation enregistrée");
  };
  const decide = async (decision) => {
    setBusy(decision);
    try {
      setData(await api(`/payouts/${pid}/decide`, { method: "POST", body: { decision } }));
      toast(decision === "approve" ? "Approbation enregistrée" : "Refus enregistré");
    } catch (e) {
      toast(e.message, "err");
      reload();
    } finally {
      setBusy(null);
    }
  };

  const done = ["transferred", "confirmed", "manual"].includes(p.status);
  if (done)
    return (
      <div className="page narrow">
        <PageHead kicker={p.mode === "manual" ? "Paiement enregistré" : "Transfert effectué"} title="Prestataire payé" tone="mint" back={`/collectes/${p.collecte.id}`} />
        <Card className="receipt">
          <div className="check-big">✓</div>
          <h2>{p.vendor.service} payé</h2>
          <div className="ticket">
            <div className="money-lg">{fmt(p.amount)}</div>
            <div className="muted">{opLabel(p.operator)} {phoneFr(p.vendor.phone)}, réf. {p.reference}</div>
            <div className="muted">{p.vendor.holder_name}, le {dateFr(p.executed_at)} à {timeFr(p.executed_at)}</div>
          </div>
          {p.mode === "transfer" ? (
            <>
              <p className="muted">Le prestataire a reçu un SMS.</p>
              {p.status === "confirmed" ? (
                <div className="status-pill ok">✓ Réception confirmée par le prestataire</div>
              ) : (
                <div className="status-pill wait"><span className="spin dark sm" /> En attente : confirmation du prestataire</div>
              )}
              {p.vendor_confirm_url && (
                <p className="note">
                  Lien de confirmation envoyé au prestataire : <a href={p.vendor_confirm_url} target="_blank" rel="noreferrer">ouvrir (démo)</a>
                </p>
              )}
            </>
          ) : (
            p.proof_url && <a className="link-btn" href={p.proof_url} target="_blank" rel="noreferrer">Voir le justificatif</a>
          )}
          <Link to={`/collectes/${p.collecte.id}`} className="btn btn-ghost block">Retour à la collecte</Link>
        </Card>
      </div>
    );

  return (
    <div className="page narrow">
      <PageHead kicker="Demande de validation" title={p.status === "rejected" ? "Demande refusée" : "À approuver"} back={`/collectes/${p.collecte.id}`} />
      <Card className="stack">
        <div className="valbox">
          <Tag tone="plum">{p.vendor.service}</Tag>
          <div className="money-xl dark">{fmt(p.amount)}</div>
          <div className="muted">vers {opLabel(p.operator)} {phoneFr(p.vendor.phone)}, <b>{p.vendor.holder_name}</b></div>
          <div className="muted">{p.collecte.title}, demandé par {p.requested_by.full_name}{p.reason ? ` : « ${p.reason} »` : ""}</div>
          <div className="muted">{p.mode === "transfer" ? "Transfert direct" : "Payé hors appli (justificatif joint)"}</div>
          {p.proof_url && <a className="link-btn" href={p.proof_url} target="_blank" rel="noreferrer">Voir le justificatif</a>}
        </div>
        <div className="approvals-head">
          <b>Validations ({p.approvals.required} requises)</b>
          <span className="approvals-count">{p.approvals.count}/{p.approvals.required}</span>
        </div>
        <div className="meter meter-mint"><i style={{ width: `${Math.min(100, (100 * p.approvals.count) / p.approvals.required)}%` }} /></div>
        <ul className="ledger">
          {p.validations.map((v) => {
            const d = DECISION[v.decision];
            return (
              <li key={v.validator.id}>
                <span className={`dot ${d ? d.dot : "wait"}`} />
                <Avatar name={v.validator.full_name} size={28} />
                <span className="grow"><b>{v.validator.full_name}</b>{v.at && <small>{timeFr(v.at)}</small>}</span>
                <Tag tone={d ? d.tone : "sun"}>{d ? d.label : "En attente"}</Tag>
              </li>
            );
          })}
        </ul>
        {p.status === "pending" && p.can_decide && (
          <div className="btn-row">
            <Button variant="ghost" loading={busy === "reject"} onClick={() => decide("reject")}>Refuser</Button>
            <Button onClick={() => setAskPin(true)}>Approuver</Button>
          </div>
        )}
        {p.status === "pending" && !p.can_decide && <p className="note center">En attente des autres validateurs… la page se met à jour toute seule.</p>}
        {p.status === "rejected" && <Tag tone={PAYOUT_STATE.rejected.tone}>Refusée par les validateurs</Tag>}
      </Card>
      <PinDialog open={askPin} onClose={() => setAskPin(false)} onConfirm={approveWithPin}
        summary={`${fmt(p.amount)} pour ${p.vendor.service} (${p.vendor.holder_name}).`} />
    </div>
  );
}
