import Icon from "../components/Icons";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Loader, PageHead, Segmented, useApi } from "../components/ui";
import CollecteCard from "./CollecteCard";

export default function Search() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [order, setOrder] = useState("recent");
  const [debounced, setDebounced] = useState(q);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setParams(q ? { q } : {}, { replace: true }); }, 250);
    return () => clearTimeout(t);
  }, [q, setParams]);

  const qs = new URLSearchParams();
  if (debounced) qs.set("q", debounced);
  if (role !== "all") qs.set("role", role);
  if (status !== "all") qs.set("status", status);
  const { data, loading } = useApi(`/collectes?${qs}`);
  const list = useMemo(() => {
    const l = [...(data || [])];
    l.sort((a, b) => (order === "recent" ? -1 : 1) * (new Date(a.created_at) - new Date(b.created_at)));
    return l;
  }, [data, order]);

  return (
    <div className="page">
      <PageHead kicker="Recherche" title="Trouver une collecte" />
      <div className="searchbar big">
        <Icon name="search" size={18} />
        <input autoFocus placeholder="Titre ou type d'événement…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="filters">
        <div>
          <small>Rôle</small>
          <Segmented small value={role} onChange={setRole}
            options={[{ value: "all", label: "Tous" }, { value: "organizer", label: "Organisateur" }, { value: "participant", label: "Participant" }]} />
        </div>
        <div>
          <small>Statut</small>
          <Segmented small value={status} onChange={setStatus}
            options={[{ value: "all", label: "Tous" }, { value: "open", label: "En cours" }, { value: "closed", label: "Clôturées" }]} />
        </div>
        <div>
          <small>Date</small>
          <Segmented small value={order} onChange={setOrder}
            options={[{ value: "recent", label: "Récentes" }, { value: "old", label: "Anciennes" }]} />
        </div>
      </div>
      <div className="muted small-title">{loading ? "Recherche…" : `${list.length} résultat${list.length > 1 ? "s" : ""}`}</div>
      {loading && !data ? <Loader /> : list.length === 0 ? (
        <Empty title="Aucune collecte trouvée">Essaie un autre mot-clé ou retire un filtre.</Empty>
      ) : (
        <div className="cards-grid stagger">{list.map((c) => <CollecteCard key={c.id} c={c} />)}</div>
      )}
    </div>
  );
}
