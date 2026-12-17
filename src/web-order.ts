import type { CartItem } from './types';

const endpoint = 'https://gwvaixuymtctmzrfoewl.supabase.co/functions/v1/la-colorada-pedidos-web';

// Stable across catalog refreshes and edits to the WhatsApp-only fields.
export function webCart(items: CartItem[]): string | null {
  if (!import.meta.env.PROD || import.meta.env.VITE_PEDIDOS_WEB !== 'true' ||
      !['lacoloradacocina.com.ar', 'www.lacoloradacocina.com.ar'].includes(location.hostname) ||
      !items.length || !globalThis.crypto?.randomUUID) return null;

  return JSON.stringify(items.map(({ dish, qty }) => ({
    code: dish.code, qty, price: dish.price,
    addon: dish.id.split('+')[1],
    choices: dish.promoChoices,
  })));
}

export function webReference(id: string) {
  return 'WEB-' + id.slice(0, 4).toUpperCase() + '-' + id.slice(4, 8).toUpperCase();
}

// Never await this from the link. WhatsApp must open even if the inbox is down.
export async function recordWebCart(id: string, lines: string) {
  await fetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({ id, items: JSON.parse(lines) }),
    keepalive: true,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
}
