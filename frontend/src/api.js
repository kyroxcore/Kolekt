// Client de l'API Django. Le jeton est stocké localement ; aucun secret serveur ici.
const BASE = import.meta.env.VITE_API_URL || "/api";

export class ApiError extends Error {
  constructor(message, data, status) {
    super(message);
    this.data = data;
    this.status = status;
  }
}

function flatten(data) {
  if (!data) return "Erreur inattendue.";
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(flatten).join(" ");
  if (data.detail) return data.detail;
  return Object.values(data).map(flatten).join(" ");
}

export async function api(path, { method = "GET", body, form, raw } = {}) {
  const headers = {};
  const token = localStorage.getItem("kolekt_token");
  if (token) headers.Authorization = `Token ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  if (raw && res.ok) return res;
  if (res.status === 204) return null;
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (res.status === 401) {
    localStorage.removeItem("kolekt_token");
    window.dispatchEvent(new Event("kolekt:logout"));
  }
  if (!res.ok) throw new ApiError(flatten(data), data, res.status);
  return data;
}

export async function download(path, filename) {
  const res = await api(path, { raw: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
