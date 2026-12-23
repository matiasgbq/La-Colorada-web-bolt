export type Origin = 'manual' | 'voice' | 'text' | 'link';
type Stage = 'start' | 'review' | 'click';
export type Signal = { journey: string; origin: Origin; stage: Stage; reference?: string };

// One journey from first addition until the cart is emptied. A retry doesn't start a sale.
export function createJourney(send: (event: Signal) => void, uuid = () => crypto.randomUUID()) {
  let first: Pick<Signal, 'journey' | 'origin'> | undefined;
  let reviewed = false;
  const references = new Set<string>();
  return {
    start(origin: Origin) {
      if (first) return;
      first = { journey: uuid(), origin };
      send({ ...first, stage: 'start' });
    },
    review() {
      if (!first || reviewed) return;
      reviewed = true;
      send({ ...first, stage: 'review' });
    },
    click(reference: string) {
      if (!first || references.has(reference)) return;
      references.add(reference);
      send({ ...first, stage: 'click', reference });
    },
    reset() { first = undefined; reviewed = false; references.clear(); },
  };
}
