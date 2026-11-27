import { Link } from "react-router-dom";
import { download } from "../api";
import { RoleTag, Ring, Tag } from "../components/ui";
import { dateFr, fmt, pct } from "../utils";

export default function CollecteCard({ c }) {
  const closed = c.status === "closed";
  const mine = c.role === "organizer";
  const progress = pct(c.collected, c.goal);
  const paid = c.my_paid > 0;
  return (
    <Link to={`/collectes/${c.id}`} className={`ccard ${closed ? "closed" : ""}`}>
      <Ring value={progress} size={64} stroke={7} color={closed ? "var(--mint)" : mine ? "var(--coral)" : "var(--plum-3)"}>
        <span className="ring-small">{closed ? "✓" : `${progress}%`}</span>
      </Ring>
      <div className="ccard-body">
        <div className="ccard-top">
          <span className="ccard-type">{c.event_type}</span>
          {closed ? <Tag tone="mint">Clôturée</Tag> : <RoleTag role={c.role === "validator" ? "validator" : c.role} />}
        </div>
        <h3>{c.title}</h3>
        {closed ? (
          <p className="muted">
            {fmt(c.collected)} · {dateFr(c.closed_at, { day: "numeric", month: "short" })} · {mine ? "Organisateur" : "Participant"}
          </p>
        ) : mine ? (
          <p className="muted">
            <b className="ink">{fmt(c.collected)}</b> / {fmt(c.goal)}
          </p>
        ) : (
          <p className={paid ? "ok-text" : "due-text"}>Ta part : {paid ? `payée ✓ (${fmt(c.my_paid)})` : "à payer"}</p>
        )}
      </div>
      {closed && (
        <button
          className="icon-btn pdf" title="Rapport PDF"
          onClick={(e) => { e.preventDefault(); download(`/collectes/${c.id}/report.pdf`, `rapport-${c.slug}.pdf`); }}
        >
          PDF
        </button>
      )}
      <span className="ccard-arrow">→</span>
    </Link>
  );
}
