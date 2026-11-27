import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { Avatar, Button, Card, ErrorBox, Field, Modal, OperatorPicker, PageHead, Stat, useToast } from "../components/ui";
import { OPERATORS, opLabel, phoneFr } from "../utils";

export function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const open = () => {
    setForm({ full_name: user.full_name, email: user.email, momo_operator: user.momo_operator || "MTN", momo_number: user.momo_number });
    setError(null);
    setEdit(true);
  };
  const save = async () => {
    setSaving(true);
    try {
      setUser(await api("/me", { method: "PATCH", body: form }));
      setEdit(false);
      toast("Profil mis à jour");
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page narrow">
      <PageHead kicker="Profil" title="Mes informations" />
      <Card className="profile-card">
        <div className="profile-hero">
          <Avatar name={user.full_name} size={84} />
          <h2>{user.full_name}</h2>
          <span className="muted">{phoneFr(user.phone)}</span>
        </div>
        <div className="stats-row two">
          <Stat label="Organisées" value={user.organized_count} tone="coral" />
          <Stat label="Rejointes" value={user.joined_count} tone="plum" />
        </div>
        <dl className="kv">
          <div><dt>E-mail</dt><dd>{user.email || <span className="muted">Non renseigné</span>}</dd></div>
          <div>
            <dt>Mon numéro Mobile Money</dt>
            <dd>{user.momo_number ? `${opLabel(user.momo_operator)} · ${user.momo_number}` : <span className="muted">Non renseigné</span>}</dd>
          </div>
        </dl>
        <Button variant="ghost" onClick={open}>Modifier le profil</Button>
      </Card>

      <Modal open={edit} onClose={() => setEdit(false)} title="Modifier le profil"
        footer={<Button loading={saving} onClick={save}>Enregistrer</Button>}>
        <div className="stack">
          <Field label="Nom complet"><input value={form.full_name || ""} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
          <Field label="E-mail" error={error?.data?.email}><input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Opérateur Mobile Money"><OperatorPicker value={form.momo_operator} onChange={(v) => setForm({ ...form, momo_operator: v })} /></Field>
          <Field label="Numéro Mobile Money"><input inputMode="tel" value={form.momo_number || ""} onChange={(e) => setForm({ ...form, momo_number: e.target.value })} /></Field>
          <ErrorBox error={error && !error.data?.email ? error : null} />
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, value, onClick, danger }) {
  return (
    <button className={`setting-row ${danger ? "danger" : ""}`} onClick={onClick}>
      <span>{label}</span>
      <b>{value} <i>›</i></b>
    </button>
  );
}

export function Settings() {
  const { user, setUser, signOut } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [modal, setModal] = useState(null);
  const [pin, setPin] = useState({ current_pin: "", pin: "" });
  const [pw, setPw] = useState({ current: "", new: "" });
  const [error, setError] = useState(null);

  const patch = async (body, msg) => {
    try {
      setUser(await api("/me", { method: "PATCH", body }));
      toast(msg);
    } catch (e) {
      toast(e.message, "err");
    }
  };
  const savePin = async () => {
    setError(null);
    try {
      await api("/me/pin", { method: "POST", body: pin });
      setUser({ ...user, has_pin: true });
      setModal(null);
      setPin({ current_pin: "", pin: "" });
      toast("Code de sécurité enregistré");
    } catch (e) {
      setError(e);
    }
  };
  const savePw = async () => {
    setError(null);
    try {
      await api("/me/password", { method: "POST", body: pw });
      setModal(null);
      setPw({ current: "", new: "" });
      toast("Mot de passe modifié");
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="page narrow">
      <PageHead kicker="Paramètres" title="Réglages" />
      <Card className="settings">
        <label className="setting-row">
          <span>Langue</span>
          <select value={user.language} onChange={(e) => patch({ language: e.target.value }, "Langue enregistrée")}>
            <option value="fr">Français</option>
            <option value="fon">Fongbè (bientôt)</option>
          </select>
        </label>
        <label className="setting-row">
          <span>Notifications</span>
          <span className="switch">
            <input type="checkbox" checked={user.notifications_enabled}
              onChange={(e) => patch({ notifications_enabled: e.target.checked }, e.target.checked ? "Notifications activées" : "Notifications désactivées")} />
            <i />
          </span>
        </label>
        <Row label="Code de sécurité (PIN)" value={user.has_pin ? "Modifier" : "Créer"} onClick={() => { setError(null); setModal("pin"); }} />
        <Row label="Mot de passe" value="Modifier" onClick={() => { setError(null); setModal("pw"); }} />
        <Row label="Confidentialité des données" value="" onClick={() => setModal("privacy")} />
        <label className="setting-row">
          <span>Moyen de paiement par défaut</span>
          <select value={user.default_operator} onChange={(e) => patch({ default_operator: e.target.value }, "Moyen de paiement enregistré")}>
            {OPERATORS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <Row label="Aide & support" value="" onClick={() => setModal("help")} />
      </Card>
      <Button variant="danger-ghost" className="block" onClick={async () => { await signOut(); nav("/"); }}>Se déconnecter</Button>

      <Modal open={modal === "pin"} onClose={() => setModal(null)} title="Code de sécurité" footer={<Button onClick={savePin}>Enregistrer</Button>}>
        <div className="stack">
          {user.has_pin && (
            <Field label="Code actuel" error={error?.data?.current_pin}>
              <input type="password" inputMode="numeric" maxLength={4} value={pin.current_pin} onChange={(e) => setPin({ ...pin, current_pin: e.target.value })} />
            </Field>
          )}
          <Field label="Nouveau code (4 chiffres)" error={error?.data?.pin}>
            <input type="password" inputMode="numeric" maxLength={4} value={pin.pin} onChange={(e) => setPin({ ...pin, pin: e.target.value })} />
          </Field>
        </div>
      </Modal>
      <Modal open={modal === "pw"} onClose={() => setModal(null)} title="Mot de passe" footer={<Button onClick={savePw}>Enregistrer</Button>}>
        <div className="stack">
          <Field label="Mot de passe actuel" error={error?.data?.current}><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="Nouveau mot de passe" error={error?.data?.new}><input type="password" value={pw.new} onChange={(e) => setPw({ ...pw, new: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal open={modal === "privacy"} onClose={() => setModal(null)} title="Confidentialité des données">
        <p>Tes données (nom, téléphone, contributions) ne sont visibles que par les membres des collectes que tu rejoins. Tu peux contribuer en <b>anonyme</b> : ton nom est alors masqué pour les autres membres.</p>
        <p>Les clés de paiement restent sur le serveur et toutes les actions sensibles sont inscrites dans un journal d'audit non modifiable.</p>
      </Modal>
      <Modal open={modal === "help"} onClose={() => setModal(null)} title="Aide & support">
        <ul className="help-list">
          <li><b>Payer ma part :</b> ouvre la collecte puis « Payer ma part ».</li>
          <li><b>Retirer de l'argent :</b> impossible seul — l'organisateur demande, les validateurs approuvent, le prestataire est payé directement.</li>
          <li><b>Un problème ?</b> Utilise « Signaler » sur la page de la collecte.</li>
        </ul>
      </Modal>
    </div>
  );
}
