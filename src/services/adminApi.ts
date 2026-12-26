import { API_URL } from "./api";
import type { TranslationLanguage, Translations } from "./translation";

// La session admin est un cookie httpOnly posé par l'API : le token n'est jamais accessible au JavaScript.
// Nettoyage de l'ancien stockage du token (versions précédentes du back-office).
try {
  localStorage.removeItem("barry-admin-token");
} catch {
  // stockage indisponible : rien à nettoyer
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Émis quand l'API rejette la session (expiré ou révoqué) : l'AuthContext déconnecte l'admin. */
export const SESSION_EXPIRED_EVENT = "barry-admin-session-expired";

const AUTH_FLOW_PATHS = ["/api/auth/login", "/api/auth/verify-2fa"];

/** Appel HTTP authentifié vers l'API ; lève une ApiError lisible si la réponse n'est pas OK. */
async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  // En-tête exigé par l'API pour accepter le cookie de session (protection CSRF)
  headers.set("X-Requested-With", "XMLHttpRequest");
  if (init.body && !(init.body instanceof FormData) && !(init.body instanceof URLSearchParams) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: "include" });
  } catch {
    throw new ApiError(0, "Connexion impossible au serveur. Vérifiez votre réseau et réessayez.");
  }
  if (!res.ok) {
    // 401 hors connexion = session expirée ou révoquée (à la connexion, c'est un mauvais identifiant)
    if (res.status === 401 && !AUTH_FLOW_PATHS.includes(path)) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    let detail = `Erreur HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
      else if (Array.isArray(body?.detail)) detail = body.detail.map((e: { msg?: string }) => e.msg).join(", ");
    } catch {
      // ignore json parse error
    }
    throw new ApiError(res.status, detail);
  }
  return res;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await send(path, init);
  if (res.status === 204) return undefined as T;
  return res.json();
}

/** Télécharge un fichier protégé via l'API (le cookie de session n'est accepté qu'avec l'en-tête anti-CSRF). */
export async function downloadFile(url: string, filename: string): Promise<void> {
  // Toujours interroger notre API, quel que soit l'hôte présent dans l'URL
  const blob = await (await send(new URL(url, API_URL).pathname)).blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export interface AdminUser {
  id: number;
  username: string;
  totpEnabled: boolean;
  createdAt: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  requires_2fa?: boolean;
  challenge_token?: string | null;
}

export async function login(username: string, password: string): Promise<TokenResponse> {
  const form = new URLSearchParams();
  form.set("username", username);
  form.set("password", password);
  return request<TokenResponse>("/api/auth/login", { method: "POST", body: form });
}

export const verify2FA = (challengeToken: string, code: string) =>
  request<TokenResponse>("/api/auth/verify-2fa", {
    method: "POST",
    body: JSON.stringify({ challengeToken, code }),
  });

export const logout = () => request<void>("/api/auth/logout", { method: "POST" });

export const getMe = () => request<AdminUser>("/api/auth/me");

export const setup2FA = () => request<{ secret: string; otpauthUri: string }>("/api/auth/2fa/setup", { method: "POST" });

export const enable2FA = (code: string) =>
  request<void>("/api/auth/2fa/enable", {
    method: "POST",
    body: JSON.stringify({ code }),
  });

export const disable2FA = (currentPassword: string, code: string) =>
  request<void>("/api/auth/2fa/disable", {
    method: "POST",
    body: JSON.stringify({ currentPassword, code }),
  });

export const changePassword = (currentPassword: string, newPassword: string) =>
  request<void>("/api/auth/password", {
    method: "PUT",
    body: JSON.stringify({ currentPassword, newPassword }),
  });

export const changeUsername = (currentPassword: string, newUsername: string) =>
  request<TokenResponse>("/api/auth/username", {
    method: "PUT",
    body: JSON.stringify({ currentPassword, newUsername }),
  });

// --- Sections ---
export interface SectionSummary {
  key: string;
  isVisible: boolean;
  content: Record<string, unknown>;
  updatedAt: string;
}

export interface SectionVisibility {
  key: string;
  isVisible: boolean;
  hideable: boolean;
}

export const listSections = () => request<SectionSummary[]>("/api/admin/sections");
export const getSection = (key: string) => request<Record<string, unknown>>(`/api/admin/sections/${key}`);
export const patchSection = (key: string, changes: Record<string, unknown>) =>
  request<Record<string, unknown>>(`/api/admin/sections/${key}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
export const getSectionVisibility = (key: string) => request<SectionVisibility>(`/api/admin/sections/${key}/visibility`);
export const setSectionVisibility = (key: string, isVisible: boolean) =>
  request<SectionVisibility>(`/api/admin/sections/${key}/visibility`, {
    method: "PUT",
    body: JSON.stringify({ isVisible }),
  });

// --- Traductions du contenu (le français reste la base) ---
export const getSectionTranslations = (key: string) => request<Translations>(`/api/admin/sections/${key}/translations`);
export const saveSectionTranslation = (key: string, lang: TranslationLanguage, override: Record<string, unknown>) =>
  request<Record<string, unknown>>(`/api/admin/sections/${key}/translations/${lang}`, { method: "PUT", body: JSON.stringify(override) });
export const getItemTranslations = (collection: string, id: number) =>
  request<Translations>(`/api/admin/${collection}/${id}/translations`);
export const saveItemTranslation = (collection: string, id: number, lang: TranslationLanguage, override: Record<string, unknown>) =>
  request<Record<string, unknown>>(`/api/admin/${collection}/${id}/translations/${lang}`, { method: "PUT", body: JSON.stringify(override) });

// --- Collections ---
export const listCollection = <T extends { id: number }>(collection: string) =>
  request<T[]>(`/api/admin/${collection}`);
export const createCollectionItem = <T>(collection: string, payload: Record<string, unknown>) =>
  request<T>(`/api/admin/${collection}`, { method: "POST", body: JSON.stringify(payload) });
export const updateCollectionItem = <T>(collection: string, id: number, payload: Record<string, unknown>) =>
  request<T>(`/api/admin/${collection}/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
export const deleteCollectionItem = (collection: string, id: number) =>
  request<void>(`/api/admin/${collection}/${id}`, { method: "DELETE" });
export const reorderCollection = <T>(collection: string, ids: number[]) =>
  request<T[]>(`/api/admin/${collection}/reorder`, { method: "PUT", body: JSON.stringify({ ids }) });

// --- Messages ---
export interface ContactMessage {
  id: number;
  createdAt: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  isRead: boolean;
}

export const listMessages = () => request<ContactMessage[]>("/api/admin/messages");
export const getUnreadCount = () => request<{ unread: number }>("/api/admin/messages/unread-count");
export const markMessageRead = (id: number, isRead: boolean) =>
  request<ContactMessage>(`/api/admin/messages/${id}`, { method: "PATCH", body: JSON.stringify({ isRead }) });
export const deleteMessage = (id: number) => request<void>(`/api/admin/messages/${id}`, { method: "DELETE" });

// --- Media ---
export interface MediaItem {
  id: number;
  filename: string;
  originalName: string;
  contentType: string;
  size: number;
  status: "processing" | "ready";
  originalSize: number | null;
  url: string;
  createdAt: string;
}

export const listMedia = () => request<MediaItem[]>("/api/admin/media");
export const uploadMedia = (file: File) => {
  const form = new FormData();
  form.append("file", file);
  return request<MediaItem>("/api/admin/media", { method: "POST", body: form });
};
export const deleteMedia = (id: number) => request<void>(`/api/admin/media/${id}`, { method: "DELETE" });

// --- Analytics ---
export interface CountryStat {
  code: string;
  visitors: number;
  pageviews: number;
}

export interface RegionStat {
  country: string;
  region: string;
  visitors: number;
  pageviews: number;
}

export interface AnalyticsSummary {
  startDate: string;
  endDate: string;
  days: number;
  geoAvailable: boolean;
  totals: { pageviews: number; uniqueVisitors: number; events: number };
  today: { pageviews: number; uniqueVisitors: number; events: number };
  activeVisitors: number;
  daily: { date: string; pageviews: number; uniqueVisitors: number }[];
  topPages: { name: string; count: number }[];
  countries: CountryStat[];
  regions: RegionStat[];
  referrers: { name: string; count: number }[];
  utmSources: { name: string; count: number }[];
  devices: { name: string; count: number }[];
  browsers: { name: string; count: number }[];
  operatingSystems: { name: string; count: number }[];
  languages: { name: string; count: number }[];
  events: { name: string; label: string | null; count: number }[];
}

export const getAnalyticsSummary = (days = 30) => request<AnalyticsSummary>(`/api/admin/analytics/summary?days=${days}`);
