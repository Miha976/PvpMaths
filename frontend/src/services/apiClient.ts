import { getServerUrl } from './serverConfig';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

// Jeton du profil actif, ajouté à chaque requête (mode en ligne)
let profileToken: string | null = null;
export function setProfileToken(token: string | null) {
  profileToken = token;
}

// Un hébergement gratuit s'endort : on prévient l'interface quand une requête traîne
const SLOW_MS = 2500;
let pending = 0;
let slowTimer: number | undefined;
const slowListeners = new Set<(slow: boolean) => void>();
export function onSlowServer(fn: (slow: boolean) => void) {
  slowListeners.add(fn);
  return () => {
    slowListeners.delete(fn);
  };
}
function track(delta: 1 | -1) {
  pending += delta;
  if (delta === 1 && pending === 1) {
    slowTimer = window.setTimeout(() => slowListeners.forEach((f) => f(true)), SLOW_MS);
  }
  if (pending === 0) {
    window.clearTimeout(slowTimer);
    slowListeners.forEach((f) => f(false));
  }
}

export async function request<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  let res: Response;
  track(1);
  try {
    res = await fetch(`${getServerUrl()}/api${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(profileToken ? { 'X-Profile-Token': profileToken } : {}),
        ...(rest.headers ?? {}),
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError('Impossible de joindre le serveur. Vérifie ta connexion internet (ou que le serveur de la maison est allumé).', 0);
  } finally {
    track(-1);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Erreur ${res.status}`, res.status);
  return data as T;
}
