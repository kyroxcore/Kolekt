// Montants en francs CFA (XOF), format béninois : « 350 000 FCFA »
export const fmt = (n) => `${Math.round(Number(n) || 0).toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;
export const short = (n) => {
  n = Number(n) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",").replace(",0", "")}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(n);
};
export const pct = (a, b) => (b ? Math.min(100, Math.round((100 * a) / b)) : 0);
export const dateFr = (d, opts = { day: "2-digit", month: "short", year: "numeric" }) =>
  d ? new Date(d).toLocaleDateString("fr-FR", opts) : "";
export const timeFr = (d) => (d ? new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "");
export const OPERATORS = [
  { id: "MTN", label: "MTN MoMo", color: "#FFCB05" },
  { id: "MOOV", label: "Moov Money", color: "#0067B1" },
  { id: "CELTIIS", label: "Celtiis Cash", color: "#E30613" },
];
export const opLabel = (id) => OPERATORS.find((o) => o.id === id)?.label || id;
export const ROLE = {
  organizer: { label: "Organisateur", cls: "role-org" },
  validator: { label: "Validateur", cls: "role-val" },
  member: { label: "Participant", cls: "role-part" },
};
export const EVENT_TYPES = ["Mariage", "Funérailles", "Baptême", "Anniversaire", "Réunion", "Sport", "Autre"];
export const daysLeftLabel = (n) => (n < 0 ? "date limite passée" : n === 0 ? "clôture aujourd'hui" : `clôture dans ${n} jour${n > 1 ? "s" : ""}`);
// +2290166000000 → +229 01 66 00 00 00
export const phoneFr = (p) => {
  const d = String(p || "").replace(/\s/g, "");
  const m = d.match(/^\+229(\d{8,10})$/);
  return m ? `+229 ${m[1].replace(/(\d{2})(?=\d)/g, "$1 ")}` : p;
};

export const capFirst = (t = "") => t.charAt(0).toUpperCase() + t.slice(1);

// Frais de service Kolekt : 1 % payé par le participant en plus de sa part (même règle que SERVICE_FEE_PERCENT côté serveur).
export const SERVICE_FEE_PERCENT = 1;
export const serviceFee = (amount) => Math.ceil((Number(amount) || 0) * SERVICE_FEE_PERCENT / 100);

// Lien de partage : si le serveur renvoie une adresse « localhost », on prend l'adresse réellement utilisée
// (par exemple l'IP du PC quand l'appli est ouverte depuis un téléphone), sinon le QR code ne marcherait pas.
export const publicLink = (url) => {
  try {
    const u = new URL(url);
    if (["localhost", "127.0.0.1"].includes(u.hostname) && !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
      return window.location.origin + u.pathname;
    }
  } catch {}
  return url;
};
