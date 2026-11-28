import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Logo } from "../components/Layout";
import { WelcomeScene } from "../components/Illustrations";
import { Button, ErrorBox, Field, LinkButton, Modal } from "../components/ui";

function AuthFrame({ kicker, title, children, aside }) {
  return (
    <div className="auth">
      <div className="auth-art">
        <Logo light />
        <WelcomeScene className="auth-illu" />
        <div className="auth-art-copy">
          <h2>La cotisation de la famille, sans prise de tête.</h2>
          <p>Chacun paie sa part par mobile money, tout le monde voit la caisse, et l'argent va directement au traiteur, à la salle ou au DJ, après l'accord de deux proches.</p>
        </div>
        <div className="auth-chips">
          <span>MTN</span>
          <span>Moov</span>
          <span>Celtiis</span>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-card">
          <div className="kicker">{kicker}</div>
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
      <Logo light />
      <div className="welcome-body">
        <WelcomeScene className="welcome-illu" />
        <h1>
          Cotisez ensemble,
          <br />
          <em>en toute confiance.</em>
        </h1>
        <p>Pour le mariage de la cousine, les funérailles de tonton ou la cotisation du quartier : chacun paie sa part depuis son téléphone, et tout le monde sait où va l'argent.</p>
        <div className="welcome-actions">
          <LinkButton to="/inscription" variant="sun">
            Créer un compte
          </LinkButton>
          <LinkButton to="/connexion" variant="glass">
            Se connecter
          </LinkButton>
        </div>
      </div>
      <div className="welcome-foot">Version de démonstration · aucun vrai argent ne circule</div>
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
