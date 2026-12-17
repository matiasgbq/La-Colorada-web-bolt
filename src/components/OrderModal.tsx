import { useEffect, useMemo, useRef, useState } from 'react';
import { X, MessageCircle, Check } from 'lucide-react';
import type { CartItem } from '../types';
import { formatARS } from '../cart';
import { recordWebCart, webCart, webReference } from '@/web-order';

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
  const lines = webCart(items);
  // A second tap or reopening the same cart must not create a second attempt.
  const id = useMemo(() => lines ? crypto.randomUUID() : null, [lines]);
  const ref = useRef<HTMLDialogElement>(null);
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState('');
  const [notes, setNotes] = useState('');
  const url = new URL(waUrl);
  url.searchParams.set('text', (url.searchParams.get('text') ?? '') + '\nDirección / retiro: ' + (address.trim() || 'A coordinar') + '\nMedio de pago: ' + (payment.trim() || 'A coordinar') + (notes.trim() ? '\nAclaraciones: ' + notes.trim() : ''));
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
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
      <div>
        <div className="bg-crimson-500 px-6 py-5 text-white flex items-center justify-between">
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

        <div className="px-6 py-5">
          <p className="text-sm text-ink-500 mb-4">
            Revisá tu pedido antes de enviarlo por WhatsApp:
          </p>
          <ul className="space-y-2.5 mb-5">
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
          <div className="flex items-center justify-between border-t border-ink-100 pt-4 mb-5">
            <span className="font-bold text-ink-600">Total</span>
            <span className="font-display text-3xl text-crimson-500">
              {formatARS(total)}
            </span>
          </div>

          <div className="space-y-3 mb-5">
            <p className="font-bold text-crimson-700 text-sm">Delivery gratis en zona. Confirmá cobertura con el local.</p>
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
          {id && <p className="mb-2 text-xs text-ink-600">
            Al continuar, compartís el carrito <strong>{webReference(id)}</strong> con el local.
            La dirección, el pago y las aclaraciones van solo por WhatsApp.
          </p>}
          <div className="flex items-center gap-2 text-xs text-ink-400 mb-5">
            <Check className="w-4 h-4 text-green-600" />
            Se abrirá WhatsApp con el mensaje listo. Envialo y esperá la confirmación del local.
          </div>

          <a
            href={url.href}
            data-contact-event="whatsapp_click"
            data-contact-position="order_modal"
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              if (id && lines) void recordWebCart(id, lines).catch(() => { /* El mensaje sigue disponible. */ });
              onClose();
            }}
            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#25D366] text-white font-bold hover:brightness-95 transition"
          >
            <MessageCircle className="w-5 h-5" />
            Enviar por WhatsApp
          </a>
          <button
            onClick={onClose}
            className="w-full mt-2 px-5 py-2 text-sm text-ink-400 hover:text-ink-700 font-medium"
          >
            Seguir armando el pedido
          </button>
        </div>
      </div>
    </dialog>
  );
}
