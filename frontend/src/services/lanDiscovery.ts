import { registerPlugin } from '@capacitor/core';
import { isNative } from './serverConfig';

// ---------------------------------------------------------------------------
// Recherche automatique du serveur PvpMaths sur le réseau local (Android).
//  1. écoute des annonces UDP diffusées par le serveur (rapide, ~2,5 s) ;
//  2. en parallèle, balayage HTTP du /24 de chaque interface du téléphone
//     (filet de sécurité si le réseau filtre le broadcast).
// Chaque candidat est confirmé par GET /api/health → {"app": "pvpmaths"}.
// ---------------------------------------------------------------------------

interface LocalAddress {
  address: string;
  prefix: number;
  name: string;
}

interface LanDiscoveryPlugin {
  getLocalAddresses(): Promise<{ addresses: LocalAddress[] }>;
  listenBeacons(options: { timeoutMs: number; port: number }): Promise<{
    servers: { host: string; port: number; name: string }[];
  }>;
}

const LanDiscovery = registerPlugin<LanDiscoveryPlugin>('LanDiscovery');

export interface FoundServer {
  url: string;
  name: string;
}

export const DEFAULT_HTTP_PORT = 5000;
const DISCOVERY_PORT = 5001;
const BEACON_LISTEN_MS = 2500;
const PROBE_TIMEOUT_MS = 1200;
const SCAN_CONCURRENCY = 48;
// données mobiles, VPN, interfaces virtuelles : inutile de les balayer
const IGNORED_INTERFACES = /^(rmnet|ccmni|pdp|tun|ppp|dummy|lo|v4-|clat|ipsec|bt-pan)/i;

export const discoveryAvailable = isNative;

/** Vérifie qu'un serveur PvpMaths répond à cette adresse. */
export async function probe(url: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<FoundServer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // requête « simple » (sans en-tête personnalisé) : pas de pré-vérification CORS
    const res = await fetch(`${url}/api/health`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.app === 'pvpmaths' ? { url, name: data.name ?? url } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Les 254 adresses du /24 autour de chaque IP locale (hors la nôtre). */
export function subnetCandidates(addresses: LocalAddress[]): string[] {
  const hosts = new Set<string>();
  const own = new Set(addresses.map((a) => a.address));
  for (const a of addresses) {
    if (IGNORED_INTERFACES.test(a.name) || a.prefix < 16 || a.address.startsWith('169.254.')) continue;
    const base = a.address.split('.').slice(0, 3).join('.');
    for (let i = 1; i < 255; i++) {
      const ip = `${base}.${i}`;
      if (!own.has(ip)) hosts.add(ip);
    }
  }
  return [...hosts];
}

async function scan(hosts: string[], onFound: (s: FoundServer) => void, signal: { cancelled: boolean }) {
  let next = 0;
  const worker = async () => {
    while (next < hosts.length && !signal.cancelled) {
      const host = hosts[next++];
      const found = await probe(`http://${host}:${DEFAULT_HTTP_PORT}`);
      if (found && !signal.cancelled) onFound(found);
    }
  };
  await Promise.all(Array.from({ length: SCAN_CONCURRENCY }, worker));
}

/**
 * Lance la recherche. `onFound` est appelé dès qu'un serveur est confirmé (affichage en direct).
 * Renvoie la liste complète, sans doublon, quand tout est terminé.
 */
export async function discoverServers(
  onFound?: (s: FoundServer) => void,
  signal: { cancelled: boolean } = { cancelled: false },
): Promise<FoundServer[]> {
  if (!discoveryAvailable) return [];
  const found = new Map<string, FoundServer>();
  const add = (s: FoundServer) => {
    if (found.has(s.url)) return;
    found.set(s.url, s);
    onFound?.(s);
  };

  const viaBeacon = LanDiscovery.listenBeacons({ timeoutMs: BEACON_LISTEN_MS, port: DISCOVERY_PORT })
    .then(async ({ servers }) => {
      const checks = await Promise.all(servers.map((s) => probe(`http://${s.host}:${s.port}`)));
      checks.forEach((c) => c && add(c));
    })
    .catch(() => undefined);

  const viaScan = LanDiscovery.getLocalAddresses()
    .then(({ addresses }) => scan(subnetCandidates(addresses), add, signal))
    .catch(() => undefined);

  await Promise.all([viaBeacon, viaScan]);
  return [...found.values()];
}

/** Version « premier trouvé » pour la reconnexion automatique au démarrage. */
export async function findFirstServer(): Promise<FoundServer | null> {
  const signal = { cancelled: false };
  return new Promise((resolve) => {
    discoverServers((s) => {
      if (!signal.cancelled) {
        signal.cancelled = true;
        resolve(s);
      }
    }, signal).then(() => resolve(null));
  });
}
