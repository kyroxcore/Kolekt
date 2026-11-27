import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { Avatar, Empty, ErrorBox, LinkButton, Loader, Segmented, useApi } from "../components/ui";
import { fmt } from "../utils";
import CollecteCard from "./CollecteCard";

export default function Dashboard({ archived }) {
  const { user } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const { data, error, loading } = useApi(`/collectes?status=${archived ? "closed" : "open"}`, { poll: 10000 });
  const list = data || [];
  const organized = list.filter((c) => c.role === "organizer");
  const due = list.filter((c) => c.role !== "organizer" && c.my_paid === 0).length;
  const hour = new Date().getHours();

  return (
    <div className="page">
      <div className="hello">
        <Avatar name={user.full_name} size={52} />
        <div>
          <span className="muted">{hour < 18 ? "Bonjour" : "Bonsoir"}</span>
          <h1>{user.full_name}</h1>
        </div>
      </div>

      <form className="searchbar" onSubmit={(e) => { e.preventDefault(); nav(`/recherche?q=${encodeURIComponent(q)}`); }}>
        <span>⌕</span>
        <input placeholder="Rechercher une collecte…" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>

      <div className="row-between">
        <Segmented
          value={archived ? "closed" : "open"}
          onChange={(v) => nav(v === "open" ? "/app" : "/archives")}
          options={[{ value: "open", label: "En cours" }, { value: "closed", label: "Archivées" }]}
        />
        <LinkButton to="/nouvelle" className="hide-mobile">+ Nouvelle collecte</LinkButton>
      </div>

      {!archived && list.length > 0 && (
        <div className="summary-strip">
          <div><b>{list.length}</b><span>en cours</span></div>
          <div><b>{organized.length}</b><span>que j'organise</span></div>
          <div><b>{fmt(organized.reduce((a, c) => a + c.collected, 0))}</b><span>réunis sur mes collectes</span></div>
          <div className={due ? "warn" : ""}><b>{due}</b><span>part{due > 1 ? "s" : ""} à payer</span></div>
        </div>
      )}

      <ErrorBox error={error} />
      {loading && !data ? (
        <Loader />
      ) : list.length === 0 ? (
        <Empty icon={archived ? "▤" : "◐"} title={archived ? "Aucune archive" : "Aucune collecte en cours"}>
          {archived ? "Les collectes clôturées apparaîtront ici avec leur rapport PDF." : "Crée ta première collecte ou rejoins-en une avec un lien de partage."}
        </Empty>
      ) : (
        <div className="cards-grid">
          {list.map((c) => <CollecteCard key={c.id} c={c} />)}
        </div>
      )}
      {archived && list.length > 0 && <p className="note center">Chaque archive garde son rapport PDF.</p>}
      <LinkButton to="/nouvelle" className="show-mobile block">+ Nouvelle collecte</LinkButton>
    </div>
  );
}
