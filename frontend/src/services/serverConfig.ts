import { Capacitor } from '@capacitor/core';

/**
 * Adresse du serveur Flask.
 * - Web : interface servie par Flask → même origine (chaîne vide) ; hébergée à part (Vercel) → VITE_DEFAULT_SERVER.
 * - Android : l'app embarque l'interface ; il faut l'IP du PC qui fait tourner le serveur.
 */
let baseUrl = '';

/**
 * Serveur en ligne intégré au moment du build (VITE_DEFAULT_SERVER, ex. https://pvpmaths.onrender.com) :
 * pour l'APK, et pour le web quand l'interface est hébergée ailleurs que Flask (Vercel).
 * Vide : même origine sur le web, adresse à saisir sur Android.
 */
export const defaultServer = (import.meta.env.VITE_DEFAULT_SERVER as string | undefined)?.replace(/\/+$/, '') ?? '';

export const isNative = Capacitor.isNativePlatform();

export function normalizeServerUrl(input: string): string {
  let url = input.trim().replace(/\/+$/, '');
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  if (!/:\d+$/.test(url.replace(/^https?:\/\//, ''))) url = `${url}:5000`;
  return url;
}

export function setServerUrl(url: string) {
  baseUrl = url;
}

export function getServerUrl(): string {
  return baseUrl;
}

/** URL utilisée par Socket.IO (undefined = même origine). */
export function socketUrl(): string | undefined {
  return baseUrl || undefined;
}
