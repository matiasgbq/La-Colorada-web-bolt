import { useEffect, useRef, useState } from 'react';
import { Mic, ShoppingBag, Volume2, VolumeX } from 'lucide-react';
import { MENU } from '@/data';
import { formatARS, useCart } from '@/cart';
import { fromSpeech, quoteDraft } from '@/order-draft';

import { startDictation, voiceFeedback, type Engine } from '@/voice-feedback';

const soundKey = 'lc-dictado-sonido';
function initialSound() {
  try { return localStorage.getItem(soundKey) !== 'off'; }
  catch { return true; }
}

const browser = window as Window & { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine };
const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
const catalog = Object.values(MENU).flat();
const example = 'Una muzza y seis empanadas, dos picantes, tres de roquefort y una de jamón y queso';
const fallback = 'No pude escuchar. Escribí el pedido o usá el micrófono del teclado.';

export function OrderAssistant() {
  const { add, count, validating } = useCart();
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<ReturnType<typeof quoteDraft>>();
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<'idle' | 'starting' | 'listening'>('idle');
  const listening = phase !== 'idle';
  const [sound, setSound] = useState(initialSound);
  const [audio] = useState(voiceFeedback);
  const cancel = useRef<() => void>();
  const panel = useRef<HTMLDetailsElement>(null);

  function review(input: string, link = false) {
    setDraft(undefined);
    setMessage('');
    try {
      setDraft(quoteDraft(link ? input : fromSpeech(input, catalog), catalog));
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Revisá el pedido.');
      return false;
    }
  }

  useEffect(() => {
    function readLink() {
      if (!location.hash.startsWith('#pedido=')) return;
      cancel.current?.();
      setPhase('idle');
      if (panel.current) {
        panel.current.open = true;
        panel.current.scrollIntoView({ block: 'start' });
      }
      setText('');
      review(location.hash.slice(8), true);
      history.replaceState(history.state, '', location.pathname + location.search + '#asistente');
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => {
      window.removeEventListener('hashchange', readLink);
      cancel.current?.();
      audio.close();
    };
  }, [audio]);

  function stop() {
    cancel.current?.();
    setPhase('idle');
    audio.close();
  }

  function toggleSound() {
    if (sound) audio.close();
    else audio.unlock();
    setSound(!sound);
    try { localStorage.setItem(soundKey, sound ? 'off' : 'on'); }
    catch { /* Keep this preference for the current visit. */ }
  }

  function dictate() {
    if (!Speech || listening) return;
    if (sound) audio.unlock();
    setPhase('starting');
    setDraft(undefined);
    setMessage('');
    const failed = () => {
      setPhase('idle');
      setMessage(fallback);
    };
    try {
      cancel.current = startDictation(Speech, {
        listening: () => setPhase('listening'),
        review: input => {
          setText(input);
          setPhase('idle');
          return review(input);
        },
        failed,
        play: audio.play,
      });
    } catch {
      failed();
      audio.play('failed');
    }
  }

  return <details id="asistente" ref={panel} className="scroll-mt-24 mx-auto max-w-xl bg-cream-50 rounded-2xl ring-1 ring-crimson-200"
    onToggle={e => { if (!e.currentTarget.open) stop(); }}>
    <summary className="cursor-pointer text-crimson-700 font-bold p-4 text-center">
      <ShoppingBag className="inline mr-2" size={19} aria-hidden="true" />Armá tu pedido por voz o texto
    </summary>
    <div className="px-4 pb-4 space-y-3 text-ink-800">
      <div className="flex items-center justify-between gap-2">
        <label className="font-semibold" htmlFor="frase">¿Qué te gustaría pedir?</label>
        {Speech && <button type="button" aria-label="Sonidos del dictado" aria-pressed={sound}
          title={sound ? 'Silenciar dictado' : 'Activar sonidos'} onClick={toggleSound}
          className="grid place-items-center size-11 shrink-0 rounded-full text-crimson-700 hover:bg-white">
          {sound ? <Volume2 aria-hidden="true" size={20} /> : <VolumeX aria-hidden="true" size={20} />}
        </button>}
      </div>
      <textarea id="frase" rows={3} maxLength={500} value={text} disabled={listening}
        onChange={e => { setText(e.target.value); setDraft(undefined); setMessage(''); }}
        className="block w-full rounded-xl p-3 border border-ink-200" placeholder={example} />
      <div className="flex gap-3 items-center flex-wrap">
        {Speech && <button className="flex gap-2 items-center rounded-xl bg-white p-3 ring-1 ring-crimson-200"
          onClick={() => listening ? stop() : dictate()}><Mic size={18} />{listening ? 'Cancelar' : 'Dictar'}</button>}
        <button disabled={!text.trim() || listening} onClick={() => review(text)}
          className="rounded-xl bg-crimson-700 p-3 font-bold text-white disabled:opacity-50">Ver propuesta</button>
      </div>
      <p className="text-xs">{Speech ? 'Al dictar, tu navegador puede procesar el audio en línea.' : 'Para dictar, usá el micrófono del teclado.'} Evitá datos personales.</p>
      <div role="status">
        {phase === 'starting' ? 'Activando el micrófono…' : phase === 'listening' ?
          <span className="inline-flex items-center gap-2 font-semibold text-crimson-700">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-crimson-600 motion-safe:animate-pulse" />Te escucho…
          </span> : message}
        {draft && <div className="rounded-xl bg-white p-4 space-y-2">
          <p className="font-bold text-green-800">Propuesta lista para revisar</p>
          {draft.items.map(({dish,qty}) => <p key={dish.id}>{qty} × {dish.name} · {formatARS(dish.price * qty)}</p>)}
          {draft.savings > 0 && <p className="font-bold text-green-800">Con la promo ahorrás {formatARS(draft.savings)}</p>}
          <p className="text-xl font-bold">Subtotal {formatARS(draft.total)}</p>
          <p className="text-sm">Revisá los precios actuales. El local confirma disponibilidad. {count > 0 && 'Se suma a tu carrito actual.'}</p>
          <button disabled={validating || listening} className="bg-crimson-700 text-white rounded-xl p-3 font-bold w-full"
            onClick={() => {
              for (const {dish, qty} of draft.items) for (let i = 0; i < qty; i++) add(dish);
              setDraft(undefined);
              setText('');
              setMessage('Agregado. Podés revisar y editar en tu carrito.');
            }}>Sumar al carrito</button>
          <button className="underline p-2" onClick={() => setDraft(undefined)}>Descartar propuesta</button>
        </div>}
      </div>
    </div>
  </details>;
}
