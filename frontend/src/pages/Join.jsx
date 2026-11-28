import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Logo } from "../components/Layout";
import Weave from "../components/Weave";
import { Button, ErrorBox, LinkButton, Loader, useApi } from "../components/ui";
import { capFirst, dateFr, daysLeftLabel, fmt, pct } from "../utils";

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
      <div className="public-card collecte-page">
        <div className="kicker">{c.event_type} organisé par {c.organizer}</div>
        <h1>{c.title}</h1>
        {c.description && <p className="collecte-desc">{c.description}</p>}
        <div className="collecte-money">
          <span className="money-xl dark">{fmt(c.collected)}</span>
          <span className="muted">collectés sur un objectif de <b className="ink">{fmt(c.goal)}</b></span>
        </div>
        <Weave value={c.collected} goal={c.goal} size="md" />
        <dl className="collecte-facts">
          <div><dt>Progression</dt><dd>{pct(c.collected, c.goal)} %</dd></div>
          <div><dt>Contributeurs</dt><dd>{c.contributors}</dd></div>
          <div><dt>Date limite</dt><dd>{dateFr(c.deadline, { day: "numeric", month: "long" })}</dd></div>
        </dl>
        <p className="note">{capFirst(daysLeftLabel(days))}. Paiement par mobile money (mode test).</p>
        {c.share_amount && <p className="note">Part {c.share_type === "fixed" ? "fixe" : "suggérée"} : <b>{fmt(c.share_amount)}</b></p>}
        <ErrorBox error={err} />
        {c.status !== "open" ? (
          <p className="note">Cette collecte est clôturée.</p>
        ) : !user ? (
          <>
            <LinkButton to={`/inscription?next=/c/${slug}`} className="block">Contribuer</LinkButton>
            <p className="note center">Un compte est créé en 30 secondes avec ton numéro de téléphone.</p>
            <LinkButton to={`/connexion?next=/c/${slug}`} variant="ghost" className="block">J'ai déjà un compte</LinkButton>
          </>
        ) : c.role ? (
          <>
            <LinkButton to={`/collectes/${c.id}/payer`} className="block">Contribuer</LinkButton>
            <LinkButton to={`/collectes/${c.id}`} variant="ghost" className="block">Voir le détail de la collecte</LinkButton>
          </>
        ) : (
          <Button loading={joining} className="block" onClick={join}>Contribuer</Button>
        )}
      </div>
    </div>
  );
}
