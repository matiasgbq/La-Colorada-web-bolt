import type { Origin } from '@/cart-journey';
import { useEffect, useRef, useState } from 'react';
import { Mic, ShoppingBag, Volume2, VolumeX, Pencil, ArrowRight, Check, X, Square, Loader2 } from 'lucide-react';
import { MENU } from '@/data';
import { formatARS, useCart } from '@/cart';
import { Clarification, halves, fromSpeech, quoteDraft } from '@/order-draft';
import { startDictation, voiceFeedback, type Engine } from '@/voice-feedback';

const soundKey = 'lc-dictado-sonido';
function initialSound() {
  try { return localStorage.getItem(soundKey) !== 'off'; }
  catch { return true; }
}

const browser = window as Window & { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine };
const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
const catalog = Object.values(MENU).flat();
const example = 'Una muzza y dos empanadas de pollo';
const fallback = 'No pude escuchar. Escribí el pedido o usá el micrófono del teclado.';

function KitchenBot({ listening, ready }: { listening: boolean; ready: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 88 92" className="w-14 min-[390px]:w-16 sm:w-20 shrink-0">
    <circle cx="44" cy="49" r="39" fill="#f9e2bd" />
    <g stroke="#45201b" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#fff" d="M17 83Q20 63 44 63T71 83Q44 97 17 83Z" />
      <path fill="#be2222" d="M31 68L36 79H52L57 68L62 70L60 87Q44 92 28 87L26 70Z" />
      <path stroke="white" d="M40 84H48" />
      <rect x="7" y="40" width="74" height="19" rx="8" fill="#d32f2f" />
      <rect x="14" y="28" width="60" height="43" rx="18" fill="#fffdf7" />
      <rect x="21" y="38" width="46" height="26" rx="12" fill="#34221f" stroke="none" />
      <path fill="white" d="M24 33L22 24C9 18 21 2 32 10C36 -1 52 -1 56 10C69 2 79 19 66 24L64 33Z" />
      <path d="M24 27H64M36 26L35 20M52 26L53 20" stroke="#d6ae91" strokeWidth="2" />
      <g stroke="#fff9eb" strokeWidth="3">
        {ready ? <path d="M29 48Q32 42 35 48M53 48Q56 42 59 48" fill="none" />
          : <path d="M32 46V50M56 46V50" />}
        {listening ? <path d="M37 55V57M42 52V60M47 53V59M52 55V57" className="motion-safe:animate-pulse" />
          : <path fill="none" d="M39 54Q44 60 49 54" />}
      </g>
      <path stroke="#ff907f" d="M28 55H31M57 55H60" />
    </g>
  </svg>;
}

export function OrderAssistant() {
  const { add, count, validating } = useCart();
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<ReturnType<typeof quoteDraft>>();
  const [question, setQuestion] = useState<Clarification>();
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<'idle' | 'starting' | 'listening'>('idle');
  const listening = phase !== 'idle';
  const [sound, setSound] = useState(initialSound);
  const [audio] = useState(voiceFeedback);
  const cancel = useRef<() => void>();
  const panel = useRef<HTMLElement>(null);
  const proposal = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (draft) proposal.current?.focus({ preventScroll: true });
  }, [draft]);
  const field = useRef<HTMLTextAreaElement>(null);
  const [writing, setWriting] = useState(false);

  function edit() {
    setQuestion(undefined);
    setWriting(true);
    setDraft(undefined);
    setMessage('');
    requestAnimationFrame(() => field.current?.focus());
  }

  const origin = useRef<Origin>('text');
  function review(input: string, source: Origin = 'text') {
    const link = source === 'link';
    origin.current = source;
    setQuestion(undefined);
    setDraft(undefined);
    setMessage('');
    try {
      setDraft(quoteDraft(link ? input : fromSpeech(input, catalog), catalog));
      setWriting(false);
      return true;
    } catch (error) {
      if (error instanceof Clarification) {
        setQuestion(error);
        setWriting(false);
        setMessage(error.message);
        return false;
      }
      setMessage(error instanceof Error ? error.message : 'Revisá el pedido.');
      setWriting(!link);
      return false;
    }
  }

  useEffect(() => {
    function readLink() {
      if (!location.hash.startsWith('#pedido=')) return;
      cancel.current?.();
      setPhase('idle');
      panel.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      setText('');
      review(location.hash.slice(8), 'link');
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

  function choose(input: string | null) {
    setQuestion(undefined);
    if (input === null) {
      setMessage(halves);
      setWriting(true);
      return false;
    }
    setText(input);
    return review(input, origin.current);
  }

  function dictate() {
    if (!Speech || listening) return;
    if (sound) audio.unlock();
    setWriting(false);
    setQuestion(undefined);
    setPhase('starting');
    setDraft(undefined);
    setMessage('');
    const failed = () => {
      setPhase('idle');
      setWriting(true);
      setMessage(fallback);
    };
    try {
      cancel.current = startDictation(Speech, {
        listening: () => setPhase('listening'),
        review: input => {
          setPhase('idle');
          if (question?.choices.some(c => c.input === null)) {
            const answer = input.toLowerCase().replace(/[.,!?¡¿]/g,'').trim().replace(/ por (?:favor|fa)$/, '');
            if (/^(?:dos|2|dos pizzas|2 pizzas|una de cada(?: gusto)?|(?:dos|2)(?: pizzas)? una de cada(?: gusto)?)$/.test(answer)) {
              return choose(question.choices[0].input);
            }
            if (/^(?:una )?(?:mitad y mitad|media y media)$/.test(answer)) return choose(null);
          }
          setText(input);
          return review(input, 'voice');
        },
        failed,
        play: audio.play,
      });
    } catch {
      failed();
      audio.play('failed');
    }
  }

  const title = phase === 'starting' ? 'Activando el micrófono…'
    : listening ? 'Te escucho…'
    : draft ? '¡Tu propuesta está lista!'
    : question ? 'Una pregunta'
    : message ? (message.startsWith('Agregado') ? '¡Listo!' : 'Revisemos tu pedido')
    : writing ? '¿Qué te gustaría pedir?' : '¡Haceme tu pedido!';

  return <section id="asistente" ref={panel} aria-label="Asistente de pedidos"
    className="scroll-mt-24 mx-auto max-w-xl rounded-3xl border border-[#eed6bc] bg-cream-100 p-3 sm:p-5 text-ink-800 shadow-sm">
    <div className="flex items-center gap-2 sm:gap-3">
      <KitchenBot listening={phase === 'listening'} ready={!!draft} />
      <div role="status" aria-atomic="true" className="relative flex-1 min-w-0 rounded-2xl bg-white py-2 px-3 before:absolute before:top-1/2 before:-left-1 before:size-3 before:rotate-45 before:bg-white">
        <h3 className="text-crimson-800 text-base sm:text-xl font-extrabold leading-tight">{title}</h3>
        {phase === 'listening'
          ? <div aria-hidden="true" className="mt-2 flex h-6 items-center gap-1">
            {[6,12,20,14,8,18,24,13,20,9,6].map((h,i) =>
              <span key={i} className="w-1 rounded-full bg-crimson-600 motion-safe:animate-pulse" style={{ height: h, animationDelay: `${i * 80}ms` }} />)}
          </div>
          : <p className="mt-1 text-sm leading-snug break-words">{message || (draft ? 'Revisá los platos antes de sumarlos.' :
            listening ? 'Esperá la señal para hablar.' : 'Yo te armo el carrito.')}</p>}
      </div>
      {Speech && !draft && <button type="button" aria-label="Sonidos del dictado" aria-pressed={sound}
        title={sound ? 'Silenciar dictado' : 'Activar sonidos'} onClick={toggleSound}
        className="grid place-items-center size-11 shrink-0 rounded-full text-crimson-800 hover:bg-white">
        {sound ? <Volume2 aria-hidden="true" size={19} /> : <VolumeX aria-hidden="true" size={19} />}
      </button>}
    </div>

    {question && <div className="mt-3 grid gap-2" role="group" aria-label={question.message}>
      {question.choices.map(({label,input}) => <button key={label} type="button"
        className="min-h-12 rounded-2xl bg-white border border-crimson-200 px-3 py-2 font-bold text-crimson-800 hover:bg-crimson-50"
        onClick={() => choose(input)}>{label}</button>)}
    </div>}
    {!draft && <>
      <div className="mt-3 flex flex-wrap gap-2">
        {Speech && <button type="button" onClick={() => listening ? stop() : dictate()}
          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-crimson-600 px-3 py-2 font-bold text-white shadow-sm hover:bg-crimson-700">
          {phase === 'starting' ? <Loader2 aria-hidden="true" className="motion-safe:animate-spin" size={20} /> :
            listening ? <Square aria-hidden="true" size={16} fill="currentColor" /> : <Mic aria-hidden="true" size={21} />}
          {listening ? 'Cancelar' : 'Hablar'}
        </button>}
        {!listening && <button type="button" aria-expanded={writing} aria-controls="pedido-escrito"
          onClick={() => { if (writing) { setWriting(false); setMessage(''); } else edit(); }}
          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-white border border-crimson-200 px-3 py-2 font-bold text-crimson-800 hover:bg-crimson-50">
          {writing ? <X size={19} aria-hidden="true" /> : <Pencil size={18} aria-hidden="true" />}
          {writing ? 'Cerrar' : text ? 'Editar' : 'Escribir'}
        </button>}
      </div>
      <div id="pedido-escrito" hidden={!writing} className="mt-3">
        <textarea ref={field} id="frase" aria-label="Tu pedido" rows={2} maxLength={500} value={text}
          onChange={e => { setText(e.target.value); setMessage(''); }}
          className="block w-full rounded-2xl p-3 border border-ink-200 text-base placeholder:text-ink-400" placeholder={example} />
        <button type="button" disabled={!text.trim()} onClick={() => review(text)}
          className="mt-2 flex w-full min-h-12 items-center justify-center gap-2 rounded-full bg-ink-800 p-3 font-bold text-white disabled:opacity-50">
          Armar mi carrito <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-ink-500">{Speech ? 'El navegador puede procesar tu voz en línea.' : 'Podés dictar con el micrófono del teclado.'} Evitá datos personales.</p>
    </>}

    {draft && <div ref={proposal} tabIndex={-1} role="group" aria-label="Propuesta para revisar"
      className="mt-3 rounded-2xl bg-white p-3 sm:p-4 shadow-sm focus-visible:outline-crimson-700">
      <ul className="divide-y divide-ink-100">
        {draft.items.map(({dish,qty}) => <li key={dish.id} className="flex gap-3 py-2 items-start">
          <img src={dish.img} alt="" className="size-14 rounded-xl object-cover shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-sm leading-snug">{qty} × {dish.name}</p>
            <p className="mt-1 text-sm tabular-nums text-ink-500">{formatARS(dish.price * qty)}</p>
          </div>
        </li>)}
      </ul>
      <div className="border-t border-dashed border-ink-200 pt-3 mt-1">
        {draft.savings > 0 && <p className="flex items-center gap-1 font-bold text-sm text-green-800">
          <Check size={16} aria-hidden="true" />Con la promo ahorrás {formatARS(draft.savings)}</p>}
        <p className="flex justify-between gap-2 flex-wrap text-lg font-bold my-1">Subtotal <span>{formatARS(draft.total)}</span></p>
        <p className="text-xs text-ink-500">{count > 0 && 'Se suma a tu carrito actual. '}Precios en pesos. El local confirma por WhatsApp.</p>
      </div>
      <button type="button" disabled={validating} className="mt-3 flex items-center justify-center gap-2 bg-crimson-600 hover:bg-crimson-700 text-white rounded-full p-3 font-bold w-full"
        onClick={() => {
          for (const {dish, qty} of draft.items) for (let i = 0; i < qty; i++) add(dish, false, true, origin.current);
          setDraft(undefined);
          setText('');
          setMessage('Agregado al carrito. Podés revisarlo y editarlo.');
        }}><ShoppingBag size={19} aria-hidden="true" />Sumar al carrito</button>
      <div className="flex flex-wrap justify-center gap-x-4 text-sm">
        {text && <button type="button" className="min-h-11 font-semibold text-crimson-800 underline" onClick={edit}>Editar pedido</button>}
        <button type="button" className="min-h-11 underline" onClick={() => { setText(''); setDraft(undefined); }}>Descartar</button>
      </div>
    </div>}
  </section>;
}
