import Icon from "../components/Icons";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { CountUp } from "../components/motion";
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
          <span className="muted">{hour < 18 ? "Bonjour" : "Bonsoir"},</span>
          <h1>{user.full_name.split(" ")[0]}</h1>
        </div>
      </div>

      <form className="searchbar" onSubmit={(e) => { e.preventDefault(); nav(`/recherche?q=${encodeURIComponent(q)}`); }}>
        <Icon name="search" size={18} />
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
          <div><b><CountUp value={organized.reduce((a, c) => a + c.collected, 0)} format={fmt} /></b><span>réunis sur mes collectes</span></div>
          <div className={due ? "warn" : ""}><b>{due}</b><span>part{due > 1 ? "s" : ""} à payer</span></div>
        </div>
      )}

      <ErrorBox error={error} />
      {loading && !data ? (
        <Loader />
      ) : list.length === 0 ? (
        <Empty title={archived ? "Pas encore d'archives" : "Rien en cours pour le moment"}>
          {archived ? "Les collectes clôturées apparaîtront ici avec leur rapport PDF." : "Lance la cotisation de ton prochain événement, ou ouvre le lien qu'un proche t'a envoyé."}
        </Empty>
      ) : (
        <div className="cards-grid stagger">
          {list.map((c) => <CollecteCard key={c.id} c={c} />)}
        </div>
      )}
      {archived && list.length > 0 && <p className="note center">Chaque archive garde son rapport PDF.</p>}
      <LinkButton to="/nouvelle" className="show-mobile block">+ Nouvelle collecte</LinkButton>
    </div>
  );
}
