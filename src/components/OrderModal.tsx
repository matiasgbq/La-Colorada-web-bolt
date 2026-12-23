import { useEffect, useMemo, useRef, useState } from 'react';
import { X, MessageCircle, Check } from 'lucide-react';
import type { CartItem } from '../types';
import { formatARS } from '../cart';
import { journey, recordWebCart, webCart, webReference } from '@/web-order';

export function OrderModal({
  open,
  onClose,
  items,
  total,
  waUrl,
}: {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  total: number;
  waUrl: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState('');
  const [notes, setNotes] = useState('');
  const url = new URL(waUrl);
  url.searchParams.set('text', (url.searchParams.get('text') ?? '') + '\nDirección / retiro: ' + (address.trim() || 'A coordinar') + '\nMedio de pago: ' + (payment.trim() || 'A coordinar') + (notes.trim() ? '\nAclaraciones: ' + notes.trim() : ''));
  const payload = webCart(items, phone, address);
  const id = useMemo(() => payload ? crypto.randomUUID() : null, [payload]);
  useEffect(() => { if (!items.length) setPhone(''); }, [items.length]);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    journey?.review();
    return () => dialog.close();
  }, [open]);

  if (!open) return null;
  if (id) url.searchParams.set('text', (url.searchParams.get('text') ?? '') + '\nReferencia: ' + webReference(id));

  return (
    <dialog
      ref={ref}
      aria-labelledby="order-review-title"
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] rounded-3xl bg-white p-0 text-ink-800 shadow-2xl backdrop:bg-ink-900/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="bg-crimson-500 px-6 py-3 text-white flex shrink-0 items-center justify-between">
          <h3 id="order-review-title" className="font-display text-2xl tracking-wide">
            Confirmá tu pedido
          </h3>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/20 flex items-center justify-center"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto px-6 py-4">
          <ul className="space-y-2.5 mb-3">
            {items.map((i) => (
              <li
                key={i.dish.id}
                className="flex items-center justify-between text-sm"
              >
                <span className="text-ink-700">
                  <span className="font-semibold text-ink-500">{i.qty}×</span>{' '}
                  {i.dish.name}
                </span>
                <span className="font-semibold text-ink-800">
                  {formatARS(i.dish.price * i.qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-ink-100 pt-2 mb-3">
            <span className="font-bold text-ink-600">Total</span>
            <span className="font-display text-3xl text-crimson-500">
              {formatARS(total)}
            </span>
          </div>

          <div className="space-y-3">
            <p className="font-bold text-crimson-700 text-sm">Delivery gratis en zona. Confirmá cobertura con el local.</p>
            {id && <label className="block text-sm font-semibold">Celular (opcional)
              <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)}
                maxLength={32} placeholder="Con código de área" aria-describedby="phone-info"
                className="block w-full mt-1 p-3 rounded-xl ring-1 ring-ink-200 font-normal text-base" />
              <span id="phone-info" className="block mt-1 text-xs text-ink-600 font-normal">
                Si dejás tu celular, La Colorada guarda el número y la dirección para comparar con pedidos anteriores.
              </span>
            </label>}
            <label className="block text-sm font-semibold">Dirección, localidad o retiro
              <input value={address} onChange={e => setAddress(e.target.value)} maxLength={180} placeholder="Calle, número, localidad, piso/depto" className="block w-full mt-1 p-3 rounded-xl ring-1 ring-ink-200 font-normal" />
            </label>
            <label className="block text-sm font-semibold">Medio de pago a consultar
              <input value={payment} onChange={e => setPayment(e.target.value)} maxLength={80} placeholder="A coordinar con el local" className="block w-full mt-1 p-3 rounded-xl ring-1 ring-ink-200 font-normal" />
            </label>
            <label className="block text-sm font-semibold">Aclaraciones (opcional)
              <textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={250} className="block w-full mt-1 p-3 rounded-xl ring-1 ring-ink-200 font-normal" />
            </label>
          </div>
        </div>
        <div className="shrink-0 px-6 pt-3 pb-2 border-t border-ink-100 bg-white">
          <div className="flex items-center gap-2 text-xs text-ink-600 mb-2">
            <Check className="w-4 h-4 shrink-0 text-green-600" />
            <span>{id && 'Compartís el carrito con el local. '}
              Enviá el mensaje por WhatsApp y esperá la confirmación.</span>
          </div>

          <a
            href={url.href}
            data-contact-event="whatsapp_click"
            data-contact-position="order_modal"
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              if (id && payload) void recordWebCart(id, payload).catch(() => { /* El mensaje sigue disponible. */ });
              onClose();
            }}
            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#25D366] text-white font-bold hover:brightness-95 transition"
          >
            <MessageCircle className="w-5 h-5" />
            Enviar por WhatsApp
          </a>
          <button
            onClick={onClose}
            className="w-full mt-1 px-5 py-2 text-sm text-ink-600 hover:text-ink-700 font-medium"
          >
            Seguir armando el pedido
          </button>
        </div>
      </div>
    </dialog>
  );
}
