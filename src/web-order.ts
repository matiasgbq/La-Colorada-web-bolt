import type { CartItem } from './types';

import { createJourney } from './cart-journey';

const endpoint = 'https://gwvaixuymtctmzrfoewl.supabase.co/functions/v1/la-colorada-pedidos-web';

function enabled() {
  return import.meta.env.PROD && import.meta.env.VITE_PEDIDOS_WEB === 'true' &&
    ['lacoloradacocina.com.ar', 'www.lacoloradacocina.com.ar'].includes(location.hostname) &&
    typeof globalThis.crypto?.randomUUID === 'function';
}

export const journey = enabled() && import.meta.env.VITE_CART_METRICS === 'true'
  ? createJourney(event => {
      void fetch(endpoint + '?vista=recorrido', {
        method: 'POST', body: JSON.stringify(event), keepalive: true,
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      }).catch(() => { /* La medición nunca bloquea el pedido. */ });
    })
  : null;

// Stable across catalog refreshes and edits to payment and notes.
export function webCart(items: CartItem[], phone: string, address: string): string | null {
  if (!enabled() || !items.length) return null;

  const lines = items.map(({ dish, qty }) => ({
    code: dish.code, qty, price: dish.price,
    addon: dish.id.split('+')[1],
    choices: dish.promoChoices,
  }));
  const celular = phone.trim().replace(/[\s().-]/g, '');
  const contact = /^\+?\d{10,16}$/.test(celular) ? { celular, direccion: address.trim() } : {};
  return JSON.stringify({ items: lines, ...contact });
}

export function webReference(id: string) {
  return 'WEB-' + id.slice(0, 4).toUpperCase() + '-' + id.slice(4, 8).toUpperCase();
}

// Neither a missing phone nor a history outage may block WhatsApp.
export async function recordWebCart(id: string, payload: string) {
  journey?.click(id);
  await fetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({ id, ...JSON.parse(payload) }),
    keepalive: true,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
}
