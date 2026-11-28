import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { CelebrationScene, WaitingScene } from "../components/Illustrations";
import { Button, Card, ErrorBox, Field, LinkButton, Loader, OperatorPicker, PageHead, Segmented, useApi } from "../components/ui";
import { SERVICE_FEE_PERCENT, dateFr, fmt, opLabel, serviceFee } from "../utils";

export default function Pay() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const { data: c } = useApi(`/collectes/${id}`);
  const [form, setForm] = useState(null);
  const [step, setStep] = useState("form"); // form | waiting
  const [error, setError] = useState(null);

  useEffect(() => {
    if (c && !form)
      setForm({
        amount: String(c.share_amount || ""),
        operator: user.momo_operator || user.default_operator || "MTN",
        phone: user.momo_number || user.phone,
        anonymous: false,
      });
  }, [c, form, user]);
  if (!c || !form) return <Loader />;
  const fixed = c.share_type === "fixed";

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setStep("waiting");
    try {
      // Laisse le temps d'afficher l'écran « confirme sur ton téléphone » (sandbox).
      const [r] = await Promise.all([
        api(`/collectes/${id}/contributions`, { method: "POST", body: { ...form, amount: Number(form.amount) } }),
        new Promise((res) => setTimeout(res, 1600)),
      ]);
      nav(`/recu/${r.reference}`, { replace: true });
    } catch (err) {
      setError(err);
      setStep("form");
    }
  };

  if (step === "waiting")
    return (
      <div className="page narrow">
        <Card className="waiting">
          <WaitingScene className="wait-illu" />
          <h2>Regarde ton téléphone</h2>
          <p className="muted">
            Une demande de {fmt(Number(form.amount) + serviceFee(form.amount))} a été envoyée au {opLabel(form.operator)} {form.phone}. Valide-la avec ton code mobile money.
          </p>
          <span className="spin dark" />
        </Card>
      </div>
    );

  return (
    <div className="page narrow">
      <PageHead title="Payer ma part" back={`/collectes/${id}`} />
      <form onSubmit={submit}>
        <Card className="stack">
          <div className="pay-for">
            <span className="muted">Pour</span>
            <b>{c.title}</b>
          </div>
          <Field label="Montant" hint={fixed ? "Part fixe définie par l'organisateur" : c.share_amount ? "Montant suggéré, tu peux le changer" : "Montant libre"}>
            <div className="money-input huge">
              <input inputMode="numeric" readOnly={fixed} required value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, "") })} placeholder="5 000" />
              <span>F</span>
            </div>
            {!fixed && (
              <div className="chips mt">
                {[c.share_amount, 2000, 5000, 10000, 25000].filter((v, i, a) => v && a.indexOf(v) === i).map((v) => (
                  <button type="button" key={v} className={`chip ${Number(form.amount) === v ? "on" : ""}`} onClick={() => setForm({ ...form, amount: String(v) })}>
                    {fmt(v)}
                  </button>
                ))}
              </div>
            )}
          </Field>
          <Field label="Opérateur">
            <OperatorPicker value={form.operator} onChange={(operator) => setForm({ ...form, operator })} />
          </Field>
          <Field label="Mon numéro">
            <input inputMode="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Afficher mon nom ?">
            <Segmented value={form.anonymous ? "anon" : "name"} onChange={(v) => setForm({ ...form, anonymous: v === "anon" })}
              options={[{ value: "name", label: "Oui" }, { value: "anon", label: "Anonyme" }]} />
          </Field>
          <dl className="fee-lines" aria-live="polite">
            <div><dt>Ta part pour la caisse</dt><dd>{fmt(form.amount || 0)}</dd></div>
            <div><dt>Frais de service ({SERVICE_FEE_PERCENT} %)</dt><dd>{fmt(serviceFee(form.amount))}</dd></div>
            <div className="total"><dt>Total débité</dt><dd>{fmt(Number(form.amount || 0) + serviceFee(form.amount))}</dd></div>
          </dl>
          <ErrorBox error={error} />
          <Button type="submit" disabled={!Number(form.amount)}>Payer {fmt(Number(form.amount || 0) + serviceFee(form.amount))}</Button>
          <p className="note center">Mode test : un numéro se terminant par 13 simule un refus.</p>
        </Card>
      </form>
    </div>
  );
}

export function Receipt() {
  const { ref } = useParams();
  const { data: r, error } = useApi(`/receipts/${ref}`);
  if (error) return <ErrorBox error={error} />;
  if (!r) return <Loader />;
  return (
    <div className="page narrow">
      <Card className="receipt">
        <CelebrationScene className="receipt-illu" />
        <h2>Merci {r.anonymous ? "" : r.contributor.split(" ")[0]} !</h2>
        <p className="muted">Ta part est bien arrivée. Tout le groupe la voit déjà dans la caisse.</p>
        <div className="ticket">
          <span className="ticket-ref">Reçu #{r.reference}</span>
          <div className="money-lg">{fmt(r.amount)}</div>
          <div className="muted">
            {r.collecte_title}, le {dateFr(r.created_at, { day: "2-digit", month: "2-digit" })}
          </div>
          <dl className="kv small">
            <div><dt>Frais de service</dt><dd>{fmt(r.fee || 0)}</dd></div>
            <div><dt>Total débité</dt><dd>{fmt(r.amount + (r.fee || 0))}</dd></div>
            <div><dt>Opérateur</dt><dd>{opLabel(r.operator)}</dd></div>
            <div><dt>Affiché comme</dt><dd>{r.anonymous ? "Anonyme" : r.contributor}</dd></div>
          </dl>
        </div>
        <p className="note">Une confirmation a été ajoutée à tes notifications.</p>
        <LinkButton variant="ghost" className="block" to="/app">Retour au tableau de bord</LinkButton>
      </Card>
    </div>
  );
}
