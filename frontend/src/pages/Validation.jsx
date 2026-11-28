import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { Avatar, Button, Card, ErrorBox, Loader, PageHead, PinDialog, Tag, useApi, useToast } from "../components/ui";
import { dateFr, fmt, opLabel, timeFr, phoneFr } from "../utils";
import { PAYOUT_STATE } from "./CollecteView";

const DECISION = { approve: { label: "Approuvé", tone: "mint", dot: "ok" }, reject: { label: "Refusé", tone: "coral", dot: "no" } };

/* Historique de la demande, reconstitué à partir des dates enregistrées par le serveur. */
function History({ p }) {
  const rows = [
    { at: p.created_at, label: `Demande créée par ${p.requested_by.full_name}`, dot: "wait" },
    ...p.validations.filter((v) => v.at).map((v) => ({
      at: v.at, label: `${v.validator.full_name} ${v.decision === "approve" ? "approuve (code PIN vérifié)" : "refuse"}`, dot: v.decision === "approve" ? "ok" : "no",
    })),
    p.executed_at && { at: p.executed_at, label: p.mode === "manual" ? "Paiement enregistré hors appli" : "Transfert envoyé (mode test)", dot: "ok" },
    p.confirmed_at && { at: p.confirmed_at, label: "Réception confirmée par le prestataire", dot: "ok" },
  ].filter(Boolean).sort((a, b) => new Date(a.at) - new Date(b.at));
  return (
    <section>
      <h3 className="small-title">Historique</h3>
      <ol className="timeline">
        {rows.map((r, i) => (
          <li key={i}><span className={`dot ${r.dot}`} /><span className="grow"><b>{r.label}</b><small>{dateFr(r.at, { day: "numeric", month: "short" })} à {timeFr(r.at)}</small></span></li>
        ))}
      </ol>
    </section>
  );
}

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
              <p className="muted"><span className="test-badge">Mode test</span> Transfert simulé : aucun argent réel n'a été envoyé. Le SMS au prestataire est simulé lui aussi.</p>
              {p.status === "confirmed" ? (
                <div className="status-pill ok">Réception confirmée par le prestataire</div>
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
          <History p={p} />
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
        </div>
        <dl className="kv">
          <div><dt>Prestataire</dt><dd>{p.vendor.service}, {p.vendor.holder_name}</dd></div>
          <div><dt>Compte</dt><dd>{opLabel(p.operator)} {phoneFr(p.vendor.phone)}</dd></div>
          <div><dt>Motif</dt><dd>{p.reason || "Paiement du poste prévu au budget"}</dd></div>
          <div><dt>Collecte</dt><dd>{p.collecte.title}</dd></div>
          <div><dt>Demandé par</dt><dd>{p.requested_by.full_name}</dd></div>
          <div><dt>Mode</dt><dd>{p.mode === "transfer" ? "Transfert direct (mode test)" : "Payé hors appli, justificatif joint"}</dd></div>
        </dl>
        <div>
          {p.proof_url && <a className="link-btn" href={p.proof_url} target="_blank" rel="noreferrer">Voir le justificatif</a>}
        </div>
        <div className="approvals-head">
          <b>Validations : {p.approvals.required} personnes différentes requises</b>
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
        <History p={p} />
      </Card>
      <PinDialog open={askPin} onClose={() => setAskPin(false)} onConfirm={approveWithPin}
        summary={`${fmt(p.amount)} pour ${p.vendor.service} (${p.vendor.holder_name}).`} />
    </div>
  );
}
