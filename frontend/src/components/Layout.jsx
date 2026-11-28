import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { dateFr, timeFr, phoneFr } from "../utils";
import Icon from "./Icons";
import { Avatar, Empty, Modal, useApi } from "./ui";

const NAV = [
  { to: "/app", label: "Mes collectes", icon: "home", end: true },
  { to: "/recherche", label: "Rechercher", icon: "search" },
  { to: "/archives", label: "Archives", icon: "archive" },
  { to: "/profil", label: "Profil", icon: "user" },
  { to: "/parametres", label: "Réglages", icon: "settings" },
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
        <Empty title="Rien de neuf pour l'instant">Les paiements reçus, relances et validations apparaîtront ici.</Empty>
      ) : (
        <ul className="notif-list">
          {data.items.map((n) => (
            <li key={n.id} className={n.read ? "" : "unread"}
              onClick={() => { if (n.collecte) { onClose(); nav(`/collectes/${n.collecte}`); } }}>
              <b>{n.title}</b>
              <span>{n.body}</span>
              <small>{dateFr(n.created_at, { day: "2-digit", month: "short" })} à {timeFr(n.created_at)}</small>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const logout = async () => {
    if (!window.confirm("Se déconnecter de Kolekt ?")) return;
    await signOut();
    navigate("/", { replace: true });
  };
  const notif = useApi("/notifications", { poll: 15000 });
  const items = user?.is_staff ? [...NAV, { to: "/admin", label: "Supervision", icon: "shield" }] : NAV;
  const unread = notif.data?.unread || 0;
  return (
    <div className="shell">
      <header className="side">
        <Link to="/app" aria-label="Accueil Kolekt"><Logo /></Link>
        <nav>
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? "on" : "")}>
              <Icon name={n.icon} className="nav-ic" />
              <span className="lbl">{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-tools">
          <NavLink to="/nouvelle" className="side-cta">
            <Icon name="plus" size={16} /> Nouvelle collecte
          </NavLink>
          <button className="bell" onClick={() => setOpen(true)} aria-label="Notifications">
            <Icon name="bell" size={19} />{unread > 0 && <span className="bell-n">{unread > 9 ? "9+" : unread}</span>}
          </button>
          <Link to="/profil" className="side-user" title={`${user?.full_name}, ${phoneFr(user?.phone)}`}>
            <Avatar name={user?.full_name} size={36} />
          </Link>
          <button className="bell" onClick={logout} aria-label="Se déconnecter" title="Se déconnecter">
            <Icon name="logout" size={19} />
          </button>
        </div>
      </header>
      <div className="main">
        <div className="topbar">
          <Logo />
          <div className="topbar-tools">
            <button className="bell" onClick={() => setOpen(true)} aria-label="Notifications">
              <Icon name="bell" size={19} />{unread > 0 && <span className="bell-n">{unread > 9 ? "9+" : unread}</span>}
            </button>
            <button className="bell" onClick={logout} aria-label="Se déconnecter" title="Se déconnecter">
              <Icon name="logout" size={19} />
            </button>
          </div>
        </div>
        <main className="content">
          <Outlet />
        </main>
      </div>
      <nav className="tabbar">
        {items.slice(0, 2).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}>
            <Icon name={n.icon} size={22} />
            {n.to === "/app" ? "Collectes" : n.label}
          </NavLink>
        ))}
        <NavLink to="/nouvelle" className="tab-plus" aria-label="Nouvelle collecte">
          <Icon name="plus" size={26} />
        </NavLink>
        {items.slice(2, 4).map((n) => (
          <NavLink key={n.to} to={n.to}>
            <Icon name={n.icon} size={22} />
            {n.label}
          </NavLink>
        ))}
      </nav>
      <Notifications open={open} onClose={() => setOpen(false)} data={notif.data} reload={notif.reload} />
    </div>
  );
}
