import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import {
  AiNote, Avatar, Button, Card, ErrorBox, Field, LinkButton, Loader, Meter, Modal, OperatorPicker, PinDialog, RoleTag,
  Segmented, Stat, Tag, useApi, useToast,
} from "../components/ui";
import Weave from "../components/Weave";
import { CountUp } from "../components/motion";
import { dateFr, daysLeftLabel, fmt, opLabel, pct, short, timeFr, phoneFr, capFirst, publicLink } from "../utils";

export const VENDOR_STATE = {
  paid: { label: "Payé", tone: "mint" },
  ready: { label: "Prêt à payer", tone: "sun" },
  validating: { label: "En validation", tone: "plum" },
  waiting: { label: "En attente", tone: "neutral" },
  unapproved: { label: "À vérifier", tone: "coral" },
};
export const PAYOUT_STATE = {
  pending: { label: "En validation", tone: "sun" },
  rejected: { label: "Refusé", tone: "coral" },
  transferred: { label: "Transféré", tone: "mint" },
  confirmed: { label: "Confirmé", tone: "mint" },
  manual: { label: "Payé hors appli", tone: "mint" },
};

function Transparency({ c, refEl }) {
  const [tab, setTab] = useState("contrib");
  const audit = useApi(tab === "audit" ? `/collectes/${c.id}/audit` : null);
  const [q, setQ] = useState("");
  const unpaid = c.members.filter((m) => m.role !== "organizer" && m.paid_total === 0);
  const norm = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const match = (name) => !q.trim() || norm(name).includes(norm(q.trim()));
  const contributors = c.contributors || [];
  const shown = contributors.filter((k) => match(k.name));
  return (
    <Card className="board" ref={refEl}>
      <div className="board-head">
        <h3>Tableau transparent</h3>
        <span className="live"><i /> Mis à jour en direct</span>
      </div>
      <Segmented small value={tab} onChange={setTab} options={[
        { value: "contrib", label: `Contributions (${contributors.length})` },
        { value: "members", label: `Qui manque (${unpaid.length})` },
        { value: "out", label: `Sorties (${c.payouts.length})` },
        { value: "audit", label: "Journal" },
      ]} />
      {(tab === "contrib" || tab === "members") && (
        <div className="board-tools">
          <input type="search" className="mini-search" placeholder="Rechercher un participant" aria-label="Rechercher un participant"
            value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="board-total">Total réuni <b>{fmt(c.stats.collected)}</b></span>
        </div>
      )}
      {tab === "contrib" && (
        <ul className="ledger">
          {contributors.length === 0 && <li className="muted">Aucune contribution pour l'instant.</li>}
          {contributors.length > 0 && shown.length === 0 && <li className="muted">Aucun participant ne correspond à « {q} ».</li>}
          {shown.map((k) => (
            <li key={k.key}>
              <Avatar name={k.name} size={30} />
              <span className="grow"><b>{k.name}</b>{k.count > 1 && <small>{k.count} versements</small>}</span>
              <b className="plus">{fmt(k.amount)}</b>
            </li>
          ))}
        </ul>
      )}
      {tab === "members" && (
        <ul className="ledger">
          {c.members.filter((m) => m.role !== "organizer" && match(m.full_name)).map((m) => (
            <li key={m.id}>
              <span className={`dot ${m.paid_total ? "ok" : "no"}`} />
              <span className="grow"><b>{m.full_name}</b><small>{m.role === "validator" ? "Validateur" : "Membre"}</small></span>
              {m.paid_total ? <Tag tone="mint">Payé, {fmt(m.paid_total)}</Tag> : <Tag tone="neutral">Pas encore</Tag>}
            </li>
          ))}
          {c.stats.expected > c.members.length && (
            <li className="muted">+ {c.stats.expected - c.members.length} participant(s) attendu(s) n'ont pas encore rejoint</li>
          )}
        </ul>
      )}
      {tab === "out" && (
        <ul className="ledger">
          {c.payouts.length === 0 && <li className="muted">Aucun paiement sortant.</li>}
          {c.payouts.map((p) => (
            <li key={p.id}>
              <span className={`dot ${p.status === "pending" ? "wait" : p.status === "rejected" ? "no" : "ok"}`} />
              <Link to={`/paiements/${p.id}`} className="grow">
                <b>{p.vendor.service}</b>
                <small>{p.vendor.holder_name}, {opLabel(p.operator)} {phoneFr(p.vendor.phone)}, réf. {p.reference}{p.reason ? `. ${p.reason}` : ""}</small>
              </Link>
              <span className="right-col">
                <b className="minus">−{fmt(p.amount)}</b>
                <Tag tone={PAYOUT_STATE[p.status].tone}>{PAYOUT_STATE[p.status].label}</Tag>
              </span>
            </li>
          ))}
        </ul>
      )}
      {tab === "audit" && (
        <ul className="ledger audit">
          {!audit.data ? <Loader /> : audit.data.map((a) => (
            <li key={a.id}>
              <span className={`dot ${a.level}`} />
              <span className="grow"><b>{a.label}</b><small>{a.actor || "Système"}</small></span>
              <span className="muted">{dateFr(a.created_at, { day: "2-digit", month: "2-digit" })} {timeFr(a.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function AiSource({ ai }) {
  return ai ? (
    <span className="ai-source on">Rédigé par l'IA (Claude) à partir des chiffres réels</span>
  ) : (
    <span className="ai-source">Texte automatique : l'IA n'est pas connectée, le texte suit un modèle à partir des chiffres réels</span>
  );
}

function AiPanel({ c, onRemind, canRemind }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState(null);
  const [asking, setAsking] = useState(null);
  const load = async () => {
    setLoading(true);
    try {
      setSummary(await api(`/collectes/${c.id}/ai/summary`, { method: "POST" }));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [c.stats.collected, c.stats.paid_out]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async (question) => {
    setAsking(question);
    try {
      setAnswer({ question, ...(await api(`/collectes/${c.id}/ai/ask`, { method: "POST", body: { question } })) });
    } finally {
      setAsking(null);
    }
  };
  return (
    <AiNote title="Assistant" loading={loading} onRefresh={load}>
      <div>
        <h4 className="ai-label">Résumé de la trésorerie</h4>
        <p>{summary?.text}</p>
        {summary && <AiSource ai={summary.ai} />}
      </div>
      {canRemind && (
        <Button variant="ghost" className="block" onClick={onRemind}>Rédiger un rappel pour ceux qui n'ont pas payé</Button>
      )}
      <div className="chips">
        {["Combien reste-t-il ?", "Qui n'a pas payé ?"].map((q) => (
          <button key={q} type="button" className="chip sm" disabled={!!asking} onClick={() => ask(q)}>{asking === q ? "…" : q}</button>
        ))}
      </div>
      {answer && (
        <div className="ai-answer">
          <p>{answer.text}</p>
          <AiSource ai={answer.ai} />
        </div>
      )}
    </AiNote>
  );
}

function RemindModal({ c, open, onClose }) {
  const toast = useToast();
  const [tone, setTone] = useState("amical");
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const gen = async (t = tone) => {
    setLoading(true);
    try {
      const d = await api(`/collectes/${c.id}/ai/reminder`, { method: "POST", body: { tone: t } });
      setData(d);
      setText(d.text);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (open) gen(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    setSending(true);
    try {
      const r = await api(`/collectes/${c.id}/remind`, { method: "POST", body: { text } });
      toast(`Relance envoyée à ${r.sent} membre(s)`);
      onClose();
    } catch (e) {
      toast(e.message, "err");
    } finally {
      setSending(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Relancer les retardataires"
      footer={<>
        <a className="btn btn-whatsapp" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${publicLink(c.share_url)}`)}`}>WhatsApp</a>
        <Button loading={sending} onClick={send} disabled={!text}>Notifier dans l'appli</Button>
      </>}>
      <div className="stack">
        <Field label="Ton du message">
          <Segmented small value={tone} onChange={(t) => { setTone(t); gen(t); }}
            options={[{ value: "amical", label: "Amical" }, { value: "formel", label: "Formel" }, { value: "pressant mais poli", label: "Pressant" }]} />
        </Field>
        <AiNote title="Message de rappel" loading={loading} onRefresh={() => gen()}>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          {data && <AiSource ai={data.ai} />}
        </AiNote>
        {data && (
          <p className="note">
            {data.unpaid.length ? <>Destinataires : {data.unpaid.join(", ")}</> : "Tous les membres inscrits ont payé."}
          </p>
        )}
      </div>
    </Modal>
  );
}

function AddVendorModal({ c, open, onClose, onDone }) {
  const toast = useToast();
  const [v, setV] = useState({ service: "", operator: "MTN", phone: "", budget: "", holder_name: "" });
  const [err, setErr] = useState(null);
  const lookup = async () => {
    try {
      const r = await api("/momo/lookup", { method: "POST", body: { operator: v.operator, phone: v.phone } });
      setV({ ...v, holder_name: r.holder_name });
    } catch (e) {
      setErr(e);
    }
  };
  const save = async () => {
    try {
      await api(`/collectes/${c.id}/vendors`, { method: "POST", body: { ...v, budget: Number(v.budget) } });
      toast("Prestataire proposé : en attente des validateurs");
      onDone();
      onClose();
    } catch (e) {
      setErr(e);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Ajouter un bénéficiaire" footer={<Button onClick={save} disabled={!v.holder_name}>Proposer aux validateurs</Button>}>
      <div className="stack">
        <p className="note">La liste des destinataires est verrouillée : ce nouveau prestataire devra être approuvé par {c.required_approvals} validateurs.</p>
        <Field label="Poste"><input value={v.service} onChange={(e) => setV({ ...v, service: e.target.value })} /></Field>
        <Field label="Montant réservé"><div className="money-input"><input inputMode="numeric" value={v.budget} onChange={(e) => setV({ ...v, budget: e.target.value.replace(/\D/g, "") })} /><span>FCFA</span></div></Field>
        <Field label="Opérateur"><OperatorPicker value={v.operator} onChange={(operator) => setV({ ...v, operator, holder_name: "" })} /></Field>
        <Field label="Numéro"><div className="vendor-edit-phone"><input value={phoneFr(v.phone)} onChange={(e) => setV({ ...v, phone: e.target.value, holder_name: "" })} /><Button variant="soft" type="button" onClick={lookup}>Vérifier</Button></div></Field>
        {v.holder_name && <div className="holder ok">Titulaire : <b>{v.holder_name}</b></div>}
        <ErrorBox error={err} />
      </div>
    </Modal>
  );
}

function SignalModal({ c, open, onClose }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const send = async () => {
    try {
      await api(`/collectes/${c.id}/signal`, { method: "POST", body: { reason } });
      toast("Signalement transmis à l'administration");
      setReason("");
      onClose();
    } catch (e) {
      toast(e.message, "err");
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Signaler un problème" footer={<Button onClick={send} disabled={!reason.trim()}>Envoyer</Button>}>
      <Field label="Que se passe-t-il ?"><textarea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}

function VendorList({ c, organizer, onApprove }) {
  return (
    <div className="vendors">
      {c.vendors.map((v) => {
        const st = VENDOR_STATE[v.state];
        return (
          <div key={v.id} className={`vendor state-${v.state}`}>
            <div className="vendor-top">
              <span className="vendor-name">{v.service}</span>
              <Tag tone={st.tone}>{st.label}</Tag>
            </div>
            <div className="vendor-meta">
              <span>{v.holder_name}, {opLabel(v.operator)}</span>
              <b>{fmt(v.budget)}</b>
            </div>
            <Meter value={v.funded} max={v.budget} tone={v.state === "paid" ? "mint" : v.state === "ready" ? "sun" : "coral"} />
            <div className="vendor-foot">
              <small>{v.state === "paid" ? "Versé" : `${v.percent}% financé`}</small>
              {organizer && v.state === "ready" && <Link className="link-btn" to={`/collectes/${c.id}/payer-prestataire?vendor=${v.id}`}>Payer</Link>}
              {v.state === "validating" && <Link className="link-btn" to={`/paiements/${v.pending_payout_id}`}>Voir la demande</Link>}
              {v.state === "unapproved" && (
                <span className="muted">
                  {v.approvals_count}/{c.required_approvals}
                  {onApprove && !v.i_approved && <button className="link-btn" onClick={() => onApprove(v.id)}> Approuver</button>}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {c.vendors.length === 0 && <p className="muted">Pas de prestataire (mode simple).</p>}
    </div>
  );
}

export default function CollecteView() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data: c, error, reload } = useApi(`/collectes/${id}`, { poll: 5000 });
  const [modal, setModal] = useState(null);
  const [pinVendor, setPinVendor] = useState(null);
  const boardRef = useRef(null);
  const vendorsRef = useRef(null);
  if (error) return <div className="page"><ErrorBox error={error} /></div>;
  if (!c) return <Loader />;

  const role = c.me.role;
  const isOrg = role === "organizer";
  const closed = c.status === "closed";
  const progress = pct(c.stats.collected, c.goal);
  const pending = c.payouts.filter((p) => p.status === "pending");
  const approveVendor = async (pin) => {
    await api(`/vendors/${pinVendor.id}/approve`, { method: "POST", body: { pin } });
    setPinVendor(null);
    toast("Bénéficiaire approuvé");
    reload();
  };

  return (
    <div className="page">
      <header className={`hero ${isOrg ? "hero-org" : "hero-part"}`}>
        <div className="hero-top">
          <Link to="/app" className="back light">← Mes collectes</Link>
          <div className="hero-actions">
            <Link to={`/collectes/${c.id}/partager`} className="chip glass">Partager</Link>
            <button className="chip glass" onClick={() => setModal("signal")}>Signaler</button>
          </div>
        </div>
        <div className="kicker light">
          {isOrg ? "Tu organises cette collecte" : role === "validator" ? "Tu participes et tu valides les paiements" : "Tu participes à cette collecte"}
        </div>
        <h1>{c.title}</h1>
        {c.description && <p className="hero-desc">{c.description}</p>}
        <div className="hero-sub">{c.event_type}, {c.mode === "simple" ? "mode simple" : "mode événement"}. {closed ? "Collecte clôturée." : `${capFirst(daysLeftLabel(c.stats.days_left))}.`}</div>

        <div className="hero-money">
          <span className="money-xl"><CountUp value={c.stats.collected} format={fmt} /></span>
          <span>réunis sur {fmt(c.goal)}</span>
        </div>
        <Weave light parts={[...c.contributions].reverse().map((k) => ({ id: k.id, amount: k.amount, label: `${k.contributor}, ${fmt(k.amount)}` }))} goal={c.goal} />
        <div className="weave-legend">
          <span><b>{c.stats.payers}</b> {c.stats.payers > 1 ? "ont payé" : "a payé"} sur {c.stats.expected} attendus</span>
          <span><b>{progress} %</b> de l'objectif</span>
        </div>
      </header>

      {isOrg && (
        <section className="org-board" aria-label="Tableau de bord organisateur">
          <dl className="org-kpis">
            <div><dt>Total collecté</dt><dd>{fmt(c.stats.collected)}</dd></div>
            <div><dt>Objectif</dt><dd>{fmt(c.goal)}</dd></div>
            <div><dt>Montant restant</dt><dd>{fmt(c.stats.remaining)}</dd></div>
            <div><dt>Contributeurs</dt><dd>{c.stats.payers} <small>sur {c.stats.expected}</small></dd></div>
            <div><dt>Prestataires</dt><dd>{c.vendors.length} <small>{c.vendors.filter((v) => v.state === "paid").length} payé{c.vendors.filter((v) => v.state === "paid").length > 1 ? "s" : ""}</small></dd></div>
            <div className={pending.length ? "is-alert" : ""}><dt>Paiements en attente</dt><dd>{pending.length}</dd></div>
          </dl>
          {!closed && (
            <div className="org-actions">
              <LinkButton to={`/collectes/${c.id}/payer-prestataire`}>Demander un paiement</LinkButton>
              <Button variant="ghost" onClick={() => vendorsRef.current?.scrollIntoView({ behavior: "smooth" })}>Gérer les prestataires</Button>
              <Button variant="ghost" onClick={() => boardRef.current?.scrollIntoView({ behavior: "smooth" })}>Voir les contributions</Button>
              <LinkButton variant="ghost" to="/nouvelle">Nouvelle collecte</LinkButton>
            </div>
          )}
        </section>
      )}

      {closed && (
        <Link to={`/collectes/${c.id}/cloture`} className="banner">
          <span>Collecte clôturée</span><span>Voir le bilan, les remerciements et le rapport PDF</span>
        </Link>
      )}

      <div className="two-col">
        <div className="col-main">
          {!isOrg && (
            <Card className="mypart">
              <div className="mypart-row">
                <span>Ma part</span>
                {c.me.paid_total ? <Tag tone="mint">Payée, {fmt(c.me.paid_total)}</Tag> : <Tag tone="coral">À payer{c.share_amount ? `, ${fmt(c.share_amount)}` : ""}</Tag>}
              </div>
              <div className="mypart-row">
                <span>Organisateur</span>
                <b>{c.organizer.full_name}</b>
              </div>
              <div className="btn-row">
                {!closed && <LinkButton to={`/collectes/${c.id}/payer`}>{c.me.paid_total ? "Donner encore" : "Payer ma part"}</LinkButton>}
                <Button variant="ghost" onClick={() => boardRef.current?.scrollIntoView({ behavior: "smooth" })}>Voir les paiements</Button>
              </div>
            </Card>
          )}

          {(role === "validator" && (c.me.pending_decisions.length > 0 || c.vendors.some((v) => v.state === "unapproved" && !v.i_approved))) && (
            <Card className="to-approve">
              <h3>À approuver</h3>
              {pending.filter((p) => c.me.pending_decisions.includes(p.id)).map((p) => (
                <Link key={p.id} to={`/paiements/${p.id}`} className="approve-item">
                  <span><b>{p.vendor.service}</b><small>{fmt(p.amount)} pour {p.vendor.holder_name}</small></span>
                  <span className="btn btn-primary sm">Examiner</span>
                </Link>
              ))}
              {c.vendors.filter((v) => v.state === "unapproved" && !v.i_approved).map((v) => (
                <div key={v.id} className="approve-item">
                  <span><b>Bénéficiaire à vérifier : {v.service}</b><small>{v.holder_name}, {opLabel(v.operator)} {phoneFr(v.phone)}, {fmt(v.budget)}</small></span>
                  <Button variant="primary" className="sm" onClick={() => setPinVendor(v)}>Vérifier</Button>
                </div>
              ))}
            </Card>
          )}

          <Card ref={vendorsRef}>
            <div className="card-head">
              <h3>Budget par prestataire</h3>
              {isOrg && !closed && <button className="link-btn" onClick={() => setModal("vendor")}>+ Bénéficiaire</button>}
            </div>
            <VendorList c={c} organizer={isOrg && !closed} onApprove={role === "validator" ? approveVendor : null} />
            {isOrg && !closed && (
              <div className="btn-row">
                <Button variant="ghost" onClick={() => setModal("remind")}>Relancer les retardataires</Button>
              </div>
            )}
            {isOrg && !closed && (
              <button className="link-btn danger mt" onClick={() => nav(`/collectes/${c.id}/cloture`)}>Clôturer la collecte…</button>
            )}
          </Card>

          <Transparency c={c} refEl={boardRef} />
        </div>

        <aside className="col-side">
          <AiPanel c={c} canRemind={isOrg && !closed} onRemind={() => setModal("remind")} />
          <Card className="people">
            <h3>Membres ({c.members.length})</h3>
            <ul>
              {c.members.slice(0, 12).map((m) => (
                <li key={m.id}>
                  <Avatar name={m.full_name} size={28} />
                  <span className="grow">{m.full_name}</span>
                  <RoleTag role={m.role} />
                </li>
              ))}
            </ul>
            <p className="note">Chaque paiement demande {c.required_approvals} validations avec code PIN, parmi {c.members.filter((m) => m.role === "validator").length} validateurs.</p>
          </Card>
        </aside>
      </div>

      <RemindModal c={c} open={modal === "remind"} onClose={() => setModal(null)} />
      <AddVendorModal c={c} open={modal === "vendor"} onClose={() => setModal(null)} onDone={reload} />
      <SignalModal c={c} open={modal === "signal"} onClose={() => setModal(null)} />
      <PinDialog open={!!pinVendor} onClose={() => setPinVendor(null)} onConfirm={approveVendor} title="Vérifier ce bénéficiaire"
        summary={pinVendor ? `${pinVendor.service} : le compte ${opLabel(pinVendor.operator)} ${phoneFr(pinVendor.phone)} appartient à ${pinVendor.holder_name}. Approuve seulement si c'est bien le vrai prestataire.` : ""} />
    </div>
  );
}
