import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Logo } from "../components/Layout";
import { Button, ErrorBox, LinkButton, Loader, Ring, useApi } from "../components/ui";
import { daysLeftLabel, fmt, pct } from "../utils";

export default function Join() {
  const { slug } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const { data: c, error } = useApi(`/public/c/${slug}`);
  const [joining, setJoining] = useState(false);
  const [err, setErr] = useState(null);
  if (error) return <div className="public"><ErrorBox error={{ message: "Collecte introuvable." }} /></div>;
  if (!c) return <Loader />;
  const days = Math.ceil((new Date(c.deadline) - new Date()) / 86400000);
  const join = async () => {
    setJoining(true);
    try {
      await api(`/join/${slug}`, { method: "POST" });
      nav(`/collectes/${c.id}/payer`);
    } catch (e) {
      setErr(e);
      setJoining(false);
    }
  };
  return (
    <div className="public">
      <Link to="/"><Logo /></Link>
      <div className="public-card">
        <div className="kicker">{c.event_type} · organisé par {c.organizer}</div>
        <h1>{c.title}</h1>
        <div className="public-progress">
          <Ring value={pct(c.collected, c.goal)} size={110} stroke={11} />
          <div>
            <div className="money-lg">{fmt(c.collected)}</div>
            <div className="muted">réunis sur {fmt(c.goal)}</div>
            <div className="muted">{c.participants} participants · {daysLeftLabel(days)}</div>
          </div>
        </div>
        {c.share_amount && <p className="note">Part {c.share_type === "fixed" ? "fixe" : "suggérée"} : <b>{fmt(c.share_amount)}</b></p>}
        <ErrorBox error={err} />
        {c.status !== "open" ? (
          <p className="note">Cette collecte est clôturée.</p>
        ) : !user ? (
          <>
            <LinkButton to={`/inscription?next=/c/${slug}`} className="block">Créer un compte pour participer</LinkButton>
            <LinkButton to={`/connexion?next=/c/${slug}`} variant="ghost" className="block">J'ai déjà un compte</LinkButton>
          </>
        ) : c.role ? (
          <LinkButton to={`/collectes/${c.id}`} className="block">Ouvrir la collecte</LinkButton>
        ) : (
          <Button loading={joining} className="block" onClick={join}>Rejoindre et payer ma part</Button>
        )}
      </div>
    </div>
  );
}
