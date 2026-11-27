import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { OPERATORS, ROLE, pct } from "../utils";

/* ---------- Anneau de progression (remplace les barres des maquettes) ---------- */
export function Ring({ value = 0, size = 76, stroke = 9, color = "var(--coral)", track = "var(--line)", children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c}
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-label">{children ?? `${Math.round(v)}%`}</div>
    </div>
  );
}

export function Meter({ value, max, tone = "coral" }) {
  return (
    <div className={`meter meter-${tone}`}>
      <i style={{ width: `${pct(value, max)}%` }} />
    </div>
  );
}

export function RoleTag({ role }) {
  const r = ROLE[role] || ROLE.member;
  return <span className={`tag ${r.cls}`}>{r.label}</span>;
}

export function Tag({ tone = "neutral", children }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export function Field({ label, hint, error, children }) {
  return (
    <label className={`field ${error ? "has-error" : ""}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Segmented({ options, value, onChange, small }) {
  return (
    <div className={`segmented ${small ? "small" : ""}`} role="tablist">
      {options.map((o) => (
        <button
          type="button" key={o.value} role="tab" aria-selected={value === o.value}
          className={value === o.value ? "on" : ""} onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function OperatorPicker({ value, onChange }) {
  return (
    <div className="ops">
      {OPERATORS.map((o) => (
        <button type="button" key={o.id} className={`op ${value === o.id ? "on" : ""}`} onClick={() => onChange(o.id)}>
          <i style={{ background: o.color }} />
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Button({ variant = "primary", loading, children, className = "", ...rest }) {
  return (
    <button className={`btn btn-${variant} ${className}`} disabled={loading || rest.disabled} {...rest}>
      {loading ? <span className="spin" /> : children}
    </button>
  );
}

export function LinkButton({ variant = "primary", to, children, className = "" }) {
  return (
    <Link to={to} className={`btn btn-${variant} ${className}`}>
      {children}
    </Link>
  );
}

export const Card = forwardRef(function Card({ className = "", children, ...rest }, ref) {
  return (
    <section ref={ref} className={`card ${className}`} {...rest}>
      {children}
    </section>
  );
});

export function PageHead({ kicker, title, back, actions, tone }) {
  return (
    <header className={`page-head ${tone ? `tone-${tone}` : ""}`}>
      <div>
        {back && (
          <Link to={back} className="back">
            ← Retour
          </Link>
        )}
        {kicker && <div className="kicker">{kicker}</div>}
        <h1>{title}</h1>
      </div>
      {actions && <div className="head-actions">{actions}</div>}
    </header>
  );
}

export function Empty({ icon = "◌", title, children }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <b>{title}</b>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Loader() {
  return (
    <div className="loader">
      <span className="spin dark" /> Chargement…
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="error-box">{String(error.message || error)}</div>;
}

export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose?.();
    if (open) window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function AiNote({ title = "Assistant IA", children, loading, onRefresh }) {
  return (
    <div className="ai-note">
      <div className="ai-head">
        <span className="ai-spark">✦</span>
        <b>{title}</b>
        {onRefresh && (
          <button className="ai-refresh" onClick={onRefresh} disabled={loading} title="Régénérer">
            ↻
          </button>
        )}
      </div>
      <div className="ai-body">{loading ? <span className="shimmer">L'assistant rédige…</span> : children}</div>
    </div>
  );
}

export function Avatar({ name = "?", size = 40 }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 55% 88%)`, color: `hsl(${hue} 45% 28%)` }}>
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}

export function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ""}`}>
      <div className="stat-v">{value}</div>
      <div className="stat-l">{label}</div>
    </div>
  );
}

/* ---------- Toasts ---------- */
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const id = useRef(0);
  const push = useCallback((text, tone = "ok") => {
    const k = ++id.current;
    setItems((x) => [...x, { k, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.k !== k)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        {items.map((i) => (
          <div key={i.k} className={`toast toast-${i.tone}`}>
            {i.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------- Données ---------- */
export function useApi(path, { poll } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api(path);
      setData(d);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    setLoading(true);
    load();
    if (!poll) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(), poll);
    return () => clearInterval(t);
  }, [load, poll]);
  return { data, error, loading, reload: load, setData };
}
