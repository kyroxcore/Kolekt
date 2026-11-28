import Icon from "../components/Icons";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { AiNote, Avatar, Button, Card, ErrorBox, Field, OperatorPicker, PageHead, Segmented, Tag, useToast } from "../components/ui";
import { EVENT_TYPES, fmt, pct, phoneFr } from "../utils";

const STEPS = ["Informations", "Budget par prestataire", "Membres & validateurs"];
const emptyVendor = () => ({ key: Math.random(), service: "", holder_name: "", operator: "MTN", phone: "", budget: "", checking: false });

function Stepper({ step }) {
  return (
    <ol className="stepper">
      {STEPS.map((s, i) => (
        <li key={s} className={i === step ? "on" : i < step ? "done" : ""}>
          <span>{i < step ? "✓" : i + 1}</span>
          <em>{s}</em>
        </li>
      ))}
    </ol>
  );
}

function VendorEditor({ v, onChange, onRemove }) {
  const set = (k, val) => onChange({ ...v, [k]: val, ...(k === "phone" || k === "operator" ? { holder_name: "" } : {}) });
  const lookup = async () => {
    onChange({ ...v, checking: true });
    try {
      const r = await api("/momo/lookup", { method: "POST", body: { operator: v.operator, phone: v.phone } });
      onChange({ ...v, holder_name: r.holder_name, checking: false, lookupError: null });
    } catch (e) {
      onChange({ ...v, checking: false, lookupError: e.message });
    }
  };
  return (
    <div className="vendor-edit">
      <div className="vendor-edit-top">
        <input className="vendor-service" placeholder="Poste (ex. Salle de fête)" value={v.service} onChange={(e) => set("service", e.target.value)} />
        <div className="money-input">
          <input inputMode="numeric" placeholder="0" value={v.budget} onChange={(e) => set("budget", e.target.value.replace(/\D/g, ""))} />
          <span>FCFA</span>
        </div>
        <button type="button" className="icon-btn" onClick={onRemove} aria-label="Retirer">✕</button>
      </div>
      <OperatorPicker value={v.operator} onChange={(val) => set("operator", val)} />
      <div className="vendor-edit-phone">
        <input inputMode="tel" placeholder="Numéro mobile money du prestataire" value={phoneFr(v.phone)} onChange={(e) => set("phone", e.target.value)} />
        <Button type="button" variant="soft" loading={v.checking} onClick={lookup} disabled={v.phone.replace(/\D/g, "").length < 8}>
          Vérifier
        </Button>
      </div>
      {v.holder_name ? (
        <div className="holder ok">Titulaire du compte : <b>{v.holder_name}</b></div>
      ) : v.lookupError ? (
        <div className="holder err">{v.lookupError}</div>
      ) : (
        <div className="holder">Vérifie le numéro pour afficher le nom du titulaire et éviter les erreurs.</div>
      )}
    </div>
  );
}

export default function Create() {
  const nav = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [info, setInfo] = useState({
    title: "", description: "", event_type: "Mariage", custom_type: "", goal: "", deadline: "", mode: "event",
    share_type: "suggested", share_amount: "", expected_participants: "",
  });
  const [vendors, setVendors] = useState([emptyVendor()]);
  const [members, setMembers] = useState([]);
  const [required, setRequired] = useState(2);
  const [ai, setAi] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const type = info.event_type === "Autre" ? info.custom_type : info.event_type;
  const goal = Number(info.goal) || 0;
  const setI = (k) => (e) => setInfo({ ...info, [k]: e.target ? e.target.value : e });
  const budgetTotal = vendors.reduce((a, v) => a + (Number(v.budget) || 0), 0);

  const loadAi = async () => {
    setAiLoading(true);
    try {
      setAi(await api("/ai/budget", { method: "POST", body: { event_type: type, participants: info.expected_participants || null, goal } }));
    } finally {
      setAiLoading(false);
    }
  };
  useEffect(() => {
    if (step === 1 && !ai) loadAi();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    const t = setTimeout(async () => setResults(await api(`/users/search?q=${encodeURIComponent(q)}`)), 250);
    return () => clearTimeout(t);
  }, [q]);

  const applyAi = () => {
    setVendors(ai.rows.map((r) => ({ ...emptyVendor(), service: r.service, budget: String(r.amount) })));
    toast("Répartition appliquée : complète les numéros des prestataires");
  };

  const validStep = () => {
    if (step === 0) {
      if (!info.title.trim() || !type.trim() || goal < 1000 || !info.deadline) return "Remplis le titre, le type, l'objectif (au moins 1 000 FCFA) et la date limite.";
      if (info.share_type !== "free" && !Number(info.share_amount)) return "Indique le montant de la part.";
    }
    if (step === 1) {
      const filled = vendors.filter((v) => v.service || v.phone || v.budget);
      if (info.mode === "event" && filled.length === 0) return "Ajoute au moins un prestataire.";
      if (filled.some((v) => !v.service || !Number(v.budget) || !v.holder_name)) return "Chaque prestataire doit avoir un poste, un montant et un numéro vérifié.";
      if (budgetTotal > goal) return "Le budget des prestataires dépasse l'objectif.";
    }
    return null;
  };

  const next = () => {
    const err = validStep();
    if (err) return setError({ message: err });
    setError(null);
    setStep(step + 1);
  };

  const submit = async () => {
    const validators = members.filter((m) => m.role === "validator").length;
    if (validators < required) return setError({ message: `Choisis au moins ${required} validateurs.` });
    setSaving(true);
    setError(null);
    try {
      const c = await api("/collectes", {
        method: "POST",
        body: {
          title: info.title, description: info.description, event_type: type, goal, deadline: info.deadline, mode: info.mode,
          share_type: info.share_type, share_amount: info.share_type === "free" ? null : Number(info.share_amount),
          expected_participants: Number(info.expected_participants) || null, required_approvals: required,
          vendors: vendors.filter((v) => v.service && v.holder_name).map(({ service, holder_name, operator, phone, budget }) => ({ service, holder_name, operator, phone, budget: Number(budget) })),
          members: members.map((m) => ({ user_id: m.id, role: m.role })),
        },
      });
      nav(`/collectes/${c.id}/partager`, { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page narrow">
      <PageHead title="Nouvelle collecte" back={step === 0 ? "/app" : undefined} />
      <Stepper step={step} />

      {step === 0 && (
        <Card className="stack">
          <Field label="Titre"><input value={info.title} onChange={setI("title")} placeholder="Mariage de Chantal" /></Field>
          <Field label="Description" hint="Facultatif. Dis en une ou deux phrases à quoi sert l'argent.">
            <textarea rows={3} maxLength={600} value={info.description} onChange={setI("description")} placeholder="Le mariage aura lieu le 5 décembre à Cotonou. L'argent servira à payer la salle, le traiteur et la décoration." />
          </Field>
          <Field label="Type d'événement">
            <div className="chips">
              {EVENT_TYPES.map((t) => (
                <button type="button" key={t} className={`chip ${info.event_type === t ? "on" : ""}`} onClick={() => setInfo({ ...info, event_type: t })}>{t}</button>
              ))}
            </div>
            {info.event_type === "Autre" && <input className="mt" placeholder="Précise le type" value={info.custom_type} onChange={setI("custom_type")} />}
          </Field>
          <div className="grid-2">
            <Field label="Objectif">
              <div className="money-input big"><input inputMode="numeric" value={info.goal} placeholder="500 000" onChange={(e) => setInfo({ ...info, goal: e.target.value.replace(/\D/g, "") })} /><span>FCFA</span></div>
            </Field>
            <Field label="Date limite"><input type="date" value={info.deadline} min={new Date().toISOString().slice(0, 10)} onChange={setI("deadline")} /></Field>
          </div>
          <Field label="Mode" hint={info.mode === "simple" ? "Petite cotisation (terrain, réunion) : les prestataires sont facultatifs." : "Grand événement avec un budget par prestataire."}>
            <Segmented value={info.mode} onChange={setI("mode")} options={[{ value: "simple", label: "Simple" }, { value: "event", label: "Événement" }]} />
          </Field>
          <Field label="Part de chaque participant">
            <Segmented small value={info.share_type} onChange={setI("share_type")}
              options={[{ value: "suggested", label: "Montant suggéré" }, { value: "fixed", label: "Part fixe" }, { value: "free", label: "Montant libre" }]} />
          </Field>
          <div className="grid-2">
            {info.share_type !== "free" && (
              <Field label={info.share_type === "fixed" ? "Part fixe par personne" : "Part suggérée"}>
                <div className="money-input"><input inputMode="numeric" value={info.share_amount} placeholder="5 000" onChange={(e) => setInfo({ ...info, share_amount: e.target.value.replace(/\D/g, "") })} /><span>FCFA</span></div>
              </Field>
            )}
            <Field label="Participants attendus" hint="Sert à proposer un budget et une part par personne.">
              <input inputMode="numeric" value={info.expected_participants} placeholder="40" onChange={(e) => setInfo({ ...info, expected_participants: e.target.value.replace(/\D/g, "") })} />
            </Field>
          </div>
        </Card>
      )}

      {step === 1 && (
        <>
          <div className="budget-bar">
            <div>
              <small>Budget prévu</small>
              <b>{fmt(budgetTotal)}</b> <span className="muted">/ objectif {fmt(goal)}</span>
            </div>
            <div className={`budget-left ${budgetTotal > goal ? "over" : ""}`}>
              {budgetTotal > goal ? `Dépasse de ${fmt(budgetTotal - goal)}` : `Marge ${fmt(goal - budgetTotal)}`}
            </div>
            <div className="meter meter-coral"><i style={{ width: `${pct(budgetTotal, goal)}%` }} /></div>
          </div>
          <AiNote title="Budget suggéré (modèle par type d'événement)" loading={aiLoading} onRefresh={loadAi}>
            {ai && (
              <>
                <p>{ai.text}</p>
                <div className="ai-rows">
                  {ai.rows.map((r) => <span key={r.service}>{r.service} <b>{fmt(r.amount)}</b></span>)}
                </div>
                <button className="link-btn" onClick={applyAi}>Appliquer cette répartition</button>
              </>
            )}
          </AiNote>
          <div className="stack">
            {vendors.map((v, i) => (
              <VendorEditor key={v.key} v={v}
                onChange={(nv) => setVendors(vendors.map((x, j) => (j === i ? nv : x)))}
                onRemove={() => setVendors(vendors.filter((_, j) => j !== i))} />
            ))}
            <button type="button" className="add-dashed" onClick={() => setVendors([...vendors, emptyVendor()])}>+ Ajouter un prestataire</button>
          </div>
          <p className="note lock-note">Destinataires verrouillés : seuls ces prestataires pourront recevoir l'argent, et chacun devra d'abord être vérifié par tes validateurs avec leur code PIN. Toi, tu ne peux pas les approuver.</p>
        </>
      )}

      {step === 2 && (
        <Card className="stack">
          <p className="muted">Tu es l'organisateur. Ajoute les membres et choisis tes validateurs.</p>
          <div className="searchbar">
            <Icon name="plus" size={18} />
            <input placeholder="Ajouter depuis mes contacts (nom ou téléphone)…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {results.length > 0 && (
            <ul className="pick-list">
              {results.filter((r) => !members.some((m) => m.id === r.id)).map((r) => (
                <li key={r.id}>
                  <Avatar name={r.full_name} size={32} />
                  <span><b>{r.full_name}</b><small>{phoneFr(r.phone)}</small></span>
                  <button className="btn btn-soft sm" onClick={() => { setMembers([...members, { ...r, role: members.filter((m) => m.role === "validator").length < required ? "validator" : "member" }]); setQ(""); }}>Ajouter</button>
                </li>
              ))}
            </ul>
          )}
          {members.length === 0 ? (
            <p className="note">Personne pour l'instant. Les autres participants pourront aussi rejoindre via le lien de partage.</p>
          ) : (
            <ul className="member-list">
              {members.map((m) => (
                <li key={m.id}>
                  <Avatar name={m.full_name} size={34} />
                  <span className="grow"><b>{m.full_name}</b><small>{phoneFr(m.phone)}</small></span>
                  <Segmented small value={m.role} onChange={(role) => setMembers(members.map((x) => (x.id === m.id ? { ...x, role } : x)))}
                    options={[{ value: "validator", label: "Validateur" }, { value: "member", label: "Membre" }]} />
                  <button className="icon-btn" onClick={() => setMembers(members.filter((x) => x.id !== m.id))}>✕</button>
                </li>
              ))}
            </ul>
          )}
          <Field label="Approbations requises pour chaque retrait">
            <Segmented small value={required} onChange={setRequired} options={[{ value: 2, label: "2 validateurs" }, { value: 3, label: "3 validateurs" }]} />
          </Field>
          <div className="info-note">
            Les validateurs approuvent les retraits ({required} sur {Math.max(members.filter((m) => m.role === "validator").length, required)}). Les membres paient leur part.
            <Tag tone={members.filter((m) => m.role === "validator").length >= required ? "mint" : "sun"}>
              {members.filter((m) => m.role === "validator").length} validateur(s)
            </Tag>
          </div>
        </Card>
      )}

      <ErrorBox error={error} />
      <div className="wizard-actions">
        {step > 0 && <Button variant="ghost" onClick={() => { setError(null); setStep(step - 1); }}>Retour</Button>}
        {step < 2 ? (
          <Button onClick={next}>{step === 0 ? "Suivant : prestataires" : "Suivant : membres"}</Button>
        ) : (
          <Button loading={saving} onClick={submit}>Créer la collecte</Button>
        )}
      </div>
    </div>
  );
}
