import { Link } from "react-router-dom";
import { download } from "../api";
import Weave from "../components/Weave";
import { RoleTag, Tag } from "../components/ui";
import { dateFr, fmt, pct } from "../utils";

export default function CollecteCard({ c }) {
  const closed = c.status === "closed";
  const mine = c.role === "organizer";
  const progress = pct(c.collected, c.goal);
  const paid = c.my_paid > 0;
  return (
    <Link to={`/collectes/${c.id}`} className={`ccard ${closed ? "closed" : ""}`}>
      <div className="ccard-body">
        <div className="ccard-top">
          <span className="ccard-type">{c.event_type}</span>
          {closed ? <Tag tone="mint">Clôturée</Tag> : <RoleTag role={c.role === "validator" ? "validator" : c.role} />}
        </div>
        <h3>{c.title}</h3>
      </div>
      <Weave size="sm" value={c.collected} goal={c.goal} />
      <div className="ccard-foot">
        {closed ? (
          <span className="muted">
            <b>{fmt(c.collected)}</b> réunis, clôturée le {dateFr(c.closed_at, { day: "numeric", month: "short" })}
          </span>
        ) : mine ? (
          <span className="muted">
            <b>{fmt(c.collected)}</b> sur {fmt(c.goal)}
          </span>
        ) : (
          <span className={paid ? "ok-text" : "due-text"}>{paid ? `Ta part est payée (${fmt(c.my_paid)})` : "Ta part reste à payer"}</span>
        )}
        {closed ? (
          <button
            className="icon-btn pdf" title="Télécharger le rapport PDF"
            onClick={(e) => { e.preventDefault(); download(`/collectes/${c.id}/report.pdf`, `rapport-${c.slug}.pdf`); }}
          >
            PDF
          </button>
        ) : (
          <span className="muted">{progress} %</span>
        )}
      </div>
    </Link>
  );
}
