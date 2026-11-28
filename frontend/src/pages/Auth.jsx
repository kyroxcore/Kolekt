import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Logo } from "../components/Layout";
import Weave from "../components/Weave";
import { fmt } from "../utils";
import { Button, ErrorBox, Field, LinkButton, Modal } from "../components/ui";

/* Un exemple concret plutôt qu'une illustration : la caisse d'un mariage, telle qu'on la voit dans l'app. */
// Mêmes chiffres que la collecte de démonstration (seed_demo) : 350 000 sur 500 000 FCFA, 10 contributeurs sur 40.
const DEMO = [
  { id: 1, who: "Tante Brigitte", when: "hier, 19 h 12", amount: 50000 },
  { id: 2, who: "Tonton Félix", when: "hier, 21 h 40", amount: 50000 },
  { id: 3, who: "Grâce T.", when: "aujourd'hui, 8 h 05", amount: 50000 },
  { id: 4, who: "Paulin G.", when: "aujourd'hui, 11 h 30", amount: 25000 },
];
const DEMO_OTHERS = { id: 5, who: "6 autres contributions", amount: 175000 };
const DEMO_COLORS = ["var(--curcuma)", "#4fa585", "#9cc5b5", "#e7c27f"];
const DEMO_GOAL = 500000;

function DemoCaisse() {
  const total = DEMO.reduce((a, d) => a + d.amount, 0) + DEMO_OTHERS.amount;
  return (
    <section className="demo-caisse" aria-label="Exemple de collecte">
      <header>
        <b>Mariage de Chantal</b>
        <span>10 contributeurs sur 40</span>
      </header>
      <div className="demo-amount">{fmt(total)}<small>sur {fmt(DEMO_GOAL)}</small></div>
      <Weave light parts={[...DEMO, DEMO_OTHERS].map((d) => ({ id: d.id, amount: d.amount, label: d.who }))} goal={DEMO_GOAL} />
      <ul className="demo-list">
        {DEMO.map((d, i) => (
          <li key={d.id}>
            <i style={{ background: DEMO_COLORS[i] }} />
            <span>{d.who}<small>{d.when}</small></span>
            <b>+{fmt(d.amount)}</b>
          </li>
        ))}
      </ul>
      <div className="demo-out">
        <span>Salle de fête, validé par 2 proches</span>
        <span>{fmt(200000)} versés</span>
      </div>
    </section>
  );
}

function AuthFrame({ kicker, title, children, aside }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <Logo light />
        <div className="auth-art-copy">
          <h2>La cotisation de la famille, sans prise de tête.</h2>
          <p>Chacun paie sa part par mobile money, tout le monde voit la caisse, et l'argent va directement au traiteur, à la salle ou au DJ, après l'accord de deux proches.</p>
        </div>
        <DemoCaisse />
        <div className="auth-chips">
          <span>MTN</span>
          <span>Moov</span>
          <span>Celtiis</span>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <h1>{title}</h1>
          {children}
        </div>
        {aside}
      </div>
    </div>
  );
}

export function Welcome() {
  return (
    <div className="welcome">
      <Logo />
      <div className="welcome-body">
        <div>
          <h1>La caisse de l'événement, visible par toute la famille.</h1>
          <p>Pour le mariage de la cousine, les funérailles de tonton ou la cotisation du quartier : chacun paie sa part depuis son téléphone, et tout le monde voit où va l'argent.</p>
          <div className="welcome-actions">
            <LinkButton to="/inscription">Créer un compte</LinkButton>
            <LinkButton to="/connexion" variant="ghost">Se connecter</LinkButton>
          </div>
        </div>
        <DemoCaisse />
      </div>
      <div className="welcome-foot">Version de démonstration. Aucun vrai argent ne circule.</div>
    </div>
  );
}

export function Login() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [forgot, setForgot] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      signIn(await api("/auth/login", { method: "POST", body: form }));
      nav(params.get("next") || "/app");
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame kicker="Connexion" title="Content de te revoir"
      aside={<p className="auth-alt">Pas de compte ? <Link to={`/inscription${params.get("next") ? `?next=${params.get("next")}` : ""}`}>Créer un compte</Link></p>}>
      <form onSubmit={submit} className="stack">
        <Field label="Téléphone ou e-mail">
          <input autoFocus required value={form.identifier} placeholder="+229 01 66 00 00 00"
            onChange={(e) => setForm({ ...form, identifier: e.target.value })} />
        </Field>
        <Field label="Mot de passe">
          <input type="password" required value={form.password} placeholder="••••••••"
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <button type="button" className="link-btn right" onClick={() => setForgot(true)}>
          Mot de passe oublié ?
        </button>
        <ErrorBox error={error} />
        <Button loading={loading} type="submit">Se connecter</Button>
      </form>
      <Modal open={forgot} onClose={() => setForgot(false)} title="Mot de passe oublié">
        <p>Pour le MVP, la réinitialisation se fait auprès de l'équipe support : écris-nous depuis le numéro de ton compte et nous vérifierons ton identité avant de te renvoyer un accès.</p>
      </Modal>
    </AuthFrame>
  );
}

export function Register() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ full_name: "", phone: "", password: "", password_confirm: "" });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const fe = error?.data || {};

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      signIn(await api("/auth/register", { method: "POST", body: form }));
      nav(params.get("next") || "/app");
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame kicker="Inscription" title="Créer mon compte"
      aside={<p className="auth-alt">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>}>
      <form onSubmit={submit} className="stack">
        <Field label="Nom complet" error={fe.full_name}>
          <input required value={form.full_name} onChange={set("full_name")} placeholder="Chantal A." />
        </Field>
        <Field label="Téléphone" error={fe.phone}>
          <input required inputMode="tel" value={form.phone} onChange={set("phone")} placeholder="+229 01 66 00 00 00" />
        </Field>
        <div className="grid-2">
          <Field label="Mot de passe" error={fe.password}>
            <input type="password" required minLength={6} value={form.password} onChange={set("password")} />
          </Field>
          <Field label="Confirmer" error={fe.password_confirm}>
            <input type="password" required value={form.password_confirm} onChange={set("password_confirm")} />
          </Field>
        </div>
        {error && !Object.keys(fe).some((k) => ["full_name", "phone", "password", "password_confirm"].includes(k)) && <ErrorBox error={error} />}
        <Button loading={loading} type="submit">Créer mon compte</Button>
        <p className="note">
          Compte unique. Tu deviens <b>organisateur</b> en créant une collecte.
        </p>
      </form>
    </AuthFrame>
  );
}
