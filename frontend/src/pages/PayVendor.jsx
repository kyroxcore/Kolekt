import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Button, Card, Empty, ErrorBox, Field, Loader, OperatorPicker, PageHead, Tag, useApi } from "../components/ui";
import { fmt, opLabel, phoneFr } from "../utils";
import { VENDOR_STATE } from "./CollecteView";

export default function PayVendor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { data: c } = useApi(`/collectes/${id}`);
  const [vendorId, setVendorId] = useState(params.get("vendor"));
  const [operator, setOperator] = useState(null);
  const [mode, setMode] = useState("transfer");
  const [reason, setReason] = useState("");
  const [proof, setProof] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const payable = (c?.vendors || []).filter((v) => v.approved && v.state !== "paid");
  const v = payable.find((x) => String(x.id) === String(vendorId)) || null;
  useEffect(() => {
    if (!vendorId && payable.length) setVendorId(String((payable.find((x) => x.state === "ready") || payable[0]).id));
  }, [c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v) setOperator(v.operator); }, [v?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c) return <Loader />;
  const amount = v ? v.budget - v.paid : 0;
  const canAfford = amount <= c.stats.available - c.stats.reserved;

  const submit = async () => {
    setSaving(true);
    setError(null);
    const form = new FormData();
    form.append("vendor_id", v.id);
    form.append("amount", amount);
    form.append("operator", operator);
    form.append("mode", mode);
    form.append("reason", reason);
    if (proof) form.append("proof", proof);
    try {
      const p = await api(`/collectes/${id}/payouts`, { method: "POST", form });
      nav(`/paiements/${p.id}`, { replace: true });
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  };

  return (
    <div className="page narrow">
      <PageHead kicker="Payer un prestataire" title="Mode de paiement" back={`/collectes/${id}`} />
      {payable.length === 0 ? (
        <Empty icon="✓" title="Tous les prestataires sont payés" />
      ) : (
        <Card className="stack">
          <Field label="Prestataire">
            <div className="vendor-pick">
              {payable.map((x) => (
                <button key={x.id} type="button" className={String(x.id) === String(vendorId) ? "on" : ""} onClick={() => setVendorId(String(x.id))}>
                  <span>{x.service}</span>
                  <Tag tone={VENDOR_STATE[x.state].tone}>{VENDOR_STATE[x.state].label}</Tag>
                </button>
              ))}
            </div>
          </Field>
          {v && (
            <>
              <div className="pay-target">
                <div>
                  <b>{v.service}</b>
                  <span className="muted">Titulaire : {v.holder_name}</span>
                  <span className="muted">{opLabel(v.operator)} · {phoneFr(v.phone)}</span>
                </div>
                <div className="money-lg">{fmt(amount)}</div>
              </div>
              {!canAfford && <div className="error-box">Fonds disponibles insuffisants ({fmt(c.stats.available - c.stats.reserved)}). Attends d'autres contributions.</div>}
              <Field label="Opérateur du prestataire">
                <OperatorPicker value={operator} onChange={setOperator} />
              </Field>
              <Field label="Mode">
                <div className="radio-cards">
                  <button type="button" className={mode === "transfer" ? "on" : ""} onClick={() => setMode("transfer")}>
                    <i />
                    <span><b>Transfert direct (recommandé)</b><small>L'appli envoie l'argent au prestataire via l'agrégateur.</small></span>
                  </button>
                  <button type="button" className={mode === "manual" ? "on" : ""} onClick={() => setMode("manual")}>
                    <i />
                    <span><b>Marquer comme payé (hors appli)</b><small>Si payé autrement ; joins un justificatif.</small></span>
                  </button>
                </div>
              </Field>
              {mode === "manual" && (
                <Field label="Justificatif (photo du reçu)" error={error?.data?.proof}>
                  <input type="file" accept="image/*,application/pdf" onChange={(e) => setProof(e.target.files[0])} />
                </Field>
              )}
              <Field label="Motif (visible par tous)">
                <input value={reason} placeholder="Ex. solde traiteur" onChange={(e) => setReason(e.target.value)} />
              </Field>
              <ErrorBox error={error && !error.data?.proof ? error : null} />
              <Button loading={saving} disabled={!canAfford || (mode === "manual" && !proof)} onClick={submit}>Demander la validation</Button>
              <p className="note center">Aucun retrait sans l'accord de {c.required_approvals} validateurs.</p>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
