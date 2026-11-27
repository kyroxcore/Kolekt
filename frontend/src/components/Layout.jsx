import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { dateFr, timeFr, phoneFr } from "../utils";
import { Avatar, Empty, Modal, useApi } from "./ui";

const NAV = [
  { to: "/app", label: "Mes collectes", icon: "◐", end: true },
  { to: "/recherche", label: "Rechercher", icon: "⌕" },
  { to: "/archives", label: "Archives", icon: "▤" },
  { to: "/profil", label: "Profil", icon: "☺" },
  { to: "/parametres", label: "Réglages", icon: "⚙" },
];

export function Logo({ light }) {
  return (
    <div className={`logo ${light ? "light" : ""}`}>
      <span className="logo-mark">
        <i />
        <i />
        <i />
      </span>
      <span className="logo-word">Kolekt</span>
    </div>
  );
}

function Notifications({ open, onClose, data, reload }) {
  const nav = useNavigate();
  const markRead = async () => {
    await api("/notifications/read", { method: "POST" });
    reload();
  };
  return (
    <Modal open={open} onClose={onClose} title="Notifications"
      footer={data?.unread ? <button className="btn btn-ghost" onClick={markRead}>Tout marquer comme lu</button> : null}>
      {!data?.items?.length ? (
        <Empty icon="🔔" title="Rien de neuf">Les paiements reçus, relances et validations apparaîtront ici.</Empty>
      ) : (
        <ul className="notif-list">
          {data.items.map((n) => (
            <li key={n.id} className={n.read ? "" : "unread"}
              onClick={() => { if (n.collecte) { onClose(); nav(`/collectes/${n.collecte}`); } }}>
              <b>{n.title}</b>
              <span>{n.body}</span>
              <small>{dateFr(n.created_at, { day: "2-digit", month: "short" })} · {timeFr(n.created_at)}</small>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const notif = useApi("/notifications", { poll: 15000 });
  const items = user?.is_staff ? [...NAV, { to: "/admin", label: "Supervision", icon: "◈" }] : NAV;
  const unread = notif.data?.unread || 0;
  return (
    <div className="shell">
      <aside className="side">
        <Logo light />
        <nav>
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? "on" : "")}>
              <span className="nav-ic">{n.icon}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <NavLink to="/nouvelle" className="side-cta">
          + Nouvelle collecte
        </NavLink>
        <div className="side-user">
          <Avatar name={user?.full_name} size={36} />
          <div>
            <b>{user?.full_name}</b>
            <small>{phoneFr(user?.phone)}</small>
          </div>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="topbar-logo">
            <Logo />
          </div>
          <button className="bell" onClick={() => setOpen(true)} aria-label="Notifications">
            🔔{unread > 0 && <span className="bell-n">{unread > 9 ? "9+" : unread}</span>}
          </button>
        </div>
        <main className="content">
          <Outlet />
        </main>
      </div>
      <nav className="tabbar">
        {items.slice(0, 2).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <span>{n.icon}</span>
            {n.label.split(" ")[0]}
          </NavLink>
        ))}
        <NavLink to="/nouvelle" className="tab-plus" aria-label="Nouvelle collecte">
          +
        </NavLink>
        {items.slice(2, 4).map((n) => (
          <NavLink key={n.to} to={n.to}>
            <span>{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
      <Notifications open={open} onClose={() => setOpen(false)} data={notif.data} reload={notif.reload} />
    </div>
  );
}
