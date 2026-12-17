// Conservative text comparison only. Keep locality, house number and unit.
function addressKey(value) {
  const key = (value ?? '').normalize('NFC').toLowerCase()
    .replace(/[áéíóúü]/g, c => c.normalize('NFD')[0])
    .replace(/[.,;\s]+/g, ' ').trim();
  if (!key || /^(retiro|retira|mostrador|a coordinar|sin direccion)\b/.test(key)) return null;
  return /[a-zñ]/.test(key) && /\d/.test(key) ? key : null;
}

export function historyFor(row) {
  if (!row.celular) return { label: 'Sin celular' };
  if (row.fichas > 1) return { label: 'Número compartido', kind: 'shared' };
  const delivered = row.fichas === 1 && row.entregados > 0;
  const priorWeb = !delivered && row.carritos_previos > 0;
  const previous = delivered ? row.destino_pedido : priorWeb ? row.destino_web : null;
  const currentKey = addressKey(row.direccion);
  const previousKey = addressKey(previous);
  const match = currentKey && previousKey ? (currentKey === previousKey ? 'same' : 'different') : null;
  const label = delivered ? (row.entregados === 1 ? '1 entrega previa' : row.entregados + ' entregas previas')
    : row.fichas === 1 ? 'En clientes · sin entregas vinculadas' : 'Sin ficha coincidente';
  return { label, previous, match, kind: delivered ? 'delivered' : priorWeb ? 'web' : 'none' };
}
