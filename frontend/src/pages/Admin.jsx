import { useState } from "react";
import { api } from "../api";
import { Button, Card, Loader, Modal, PageHead, Stat, Tag, useApi, useToast } from "../components/ui";
import { dateFr, fmt, short, timeFr } from "../utils";

export default function Admin() {
  const toast = useToast();
  const { data, reload } = useApi("/admin/overview", { poll: 8000 });
  const reports = useApi("/admin/reports");
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  if (!data) return <Loader />;
  const resolve = async (id) => {
    await api(`/admin/reports/${id}/resolve`, { method: "POST" });
    toast("Signalement traité");
    reports.reload();
    reload();
  };
  const audit = data.audit.filter((a) => !filter || `${a.label} ${a.collecte_title} ${a.actor}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="page">
      <PageHead title="Supervision"
        actions={<Button variant="plum" onClick={() => setOpen(true)}>Signalements ({data.reports_open})</Button>} />
      <div className="stats-row four">
        <Card><Stat label="Collectes" value={data.collectes} tone="plum" /><small className="muted">{data.collectes_open} en cours</small></Card>
        <Card><Stat label="Utilisateurs" value={data.users} tone="coral" /></Card>
        <Card><Stat label="Volume (FCFA)" value={short(data.volume)} tone="mint" /><small className="muted">{fmt(data.volume)}</small></Card>
        <Card><Stat label="Versé aux prestataires" value={short(data.paid_out)} tone="sun" /></Card>
      </div>
      <Card>
        <div className="card-head">
          <h3>Journal d'audit <Tag tone="neutral">non modifiable</Tag></h3>
          <input className="mini-search" placeholder="Filtrer…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <ul className="ledger audit">
          {audit.map((a) => (
            <li key={a.id}>
              <span className={`dot ${a.level}`} />
              <span className="grow"><b>{a.label}</b><small>{a.collecte_title || "Sans collecte"}, par {a.actor || "le système"}</small></span>
              <span className="muted nowrap">{dateFr(a.created_at, { day: "2-digit", month: "2-digit" })} {timeFr(a.created_at)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Signalements">
        {!reports.data?.length ? <p className="muted">Aucun signalement.</p> : (
          <ul className="ledger">
            {reports.data.map((r) => (
              <li key={r.id}>
                <span className={`dot ${r.resolved ? "ok" : "no"}`} />
                <span className="grow"><b>{r.collecte}</b><small>{r.reporter}, le {dateFr(r.created_at)} : {r.reason}</small></span>
                {r.resolved ? <Tag tone="mint">Traité</Tag> : <Button variant="soft" className="sm" onClick={() => resolve(r.id)}>Traiter</Button>}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
