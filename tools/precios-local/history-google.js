// One verifier per tab. Access and refresh tokens never go into storage.
const key = 'lc.history.pkce';
export const historyUrl = 'https://la-colorada-precios-local.vercel.app/pedidos-web.html';
export const metricsUrl = 'https://la-colorada-precios-local.vercel.app/metricas.html';
const metricsKey = 'lc.metrics.pkce';

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function startGoogle(base, storage, view = 'history') {
  const metrics = view === 'metrics' || view === 'carts';
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const url = new URL('/auth/v1/authorize', base);
  url.search = new URLSearchParams({
    provider: 'google', prompt: 'select_account', redirect_to: metrics ? metricsUrl : historyUrl,
    code_challenge: base64url(new Uint8Array(digest)), code_challenge_method: 's256',
  });
  if (view === 'metrics') url.searchParams.set('scopes',
    'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly');
  storage.setItem(metrics ? metricsKey : key, JSON.stringify({ verifier, expires: Date.now() + 10 * 60_000, view }));
  return url.href;
}

export function takeGoogleCode(url, storage) {
  const target = url.origin + url.pathname;
  if (target !== historyUrl && target !== metricsUrl) return null;
  const storageKey = target === metricsUrl ? metricsKey : key;
  const pending = storage.getItem(storageKey);
  storage.removeItem(storageKey);
  const codes = url.searchParams.getAll('code');
  if (!pending || codes.length !== 1 || !codes[0] || url.searchParams.has('error') ||
      url.searchParams.has('error_code') || url.hash.length > 1) return null;
  const { verifier, expires, view } = JSON.parse(pending);
  if (typeof verifier !== 'string' || !/^[\w-]{43}$/.test(verifier) ||
      !Number.isFinite(expires) || expires <= Date.now()) return null;
  const credentials = { auth_code: codes[0], code_verifier: verifier };
  return target === metricsUrl ? { credentials, googleReports: view === 'metrics' } : credentials;
}
