import { GA_PROPERTY, PROPERTY, parseReport, rate } from './metrics-model.js';

const events = {
  whatsapp_click: 'whatsappClicks', phone_click: 'phoneClicks', directions_click: 'directionsClicks',
  blog_cta_click: 'blogClicks', flyer_visit: 'flyerVisits', promo_add: 'promoAdds',
};
const local = new Map(Object.entries({
  'san isidro': [-34.47, -58.51], boulogne: [-34.51, -58.57], 'martínez': [-34.49, -58.50],
  martinez: [-34.49, -58.50], 'san fernando': [-34.44, -58.56], tigre: [-34.43, -58.58],
  'vicente lópez': [-34.52, -58.48], olivos: [-34.51, -58.49], beccar: [-34.46, -58.53],
  'buenos aires': [-34.60, -58.38],
}));

function shift(day, delta) {
  return new Date(Date.parse(day) + delta * 86400000).toISOString().slice(0, 10);
}

// Match the private exporter's three-day processing delay. Never infer earlier cart zeros.
export function windows(today) {
  const end = shift(today, -3);
  return [7, 28].flatMap(size => [0, size].map(offset => ({
    from: shift(end, 1 - size - offset), to: shift(end, -offset),
  })));
}
// The server supplies today's civil date in Buenos Aires, including when the device is abroad.
export function closedWeeks(today) {
  const end = shift(today, -(new Date(today).getUTCDay() || 7));
  return [0, 7].map(offset => ({ from: shift(end, -6 - offset), to: shift(end, -offset) }));
}

const start = '2026-12-17'; // launch day was only partially observed
export function cartSummary(days, { from, to }) {
  const slots = Array.from({ length: (Date.parse(to) - Date.parse(from)) / 86400000 + 1 }, (_, i) => {
    const date = shift(from, i);
    return { date, row: days.find(d => d.dia === date), partial: date === start || date === days[0]?.dia };
  });
  const observed = slots.filter(s => s.row);
  const complete = observed.length === slots.length && observed.every(s => !s.partial);
  const sum = key => observed.length && observed.every(s => Number.isSafeInteger(s.row[key]))
    ? observed.reduce((total, s) => total + s.row[key], 0) : null;
  const count = sum('carritos'), amount = sum('importe');
  return { slots, complete, first: observed[0]?.date, last: observed.at(-1)?.date, count, amount,
    units: sum('unidades'), phones: sum('con_celular'), average: rate(amount, count) };
}
export function cartTotals(days, from, to) {
  const summary = cartSummary(days, { from, to });
  return summary.complete ? summary.count : null;
}
export function validDays(days) {
  if (!Array.isArray(days) || !days.length || days.length > 59) return false;
  return days.every((d, i) => d && /^\d{4}-\d\d-\d\d$/.test(d.dia) && d.dia >= start &&
    Number.isFinite(Date.parse(d.dia)) && d.dia === shift(days[0].dia, -i) &&
    Number.isSafeInteger(d.carritos) && d.carritos >= 0 &&
    [d.importe, d.unidades, d.con_celular].every(n => n == null ||
      (Number.isSafeInteger(n) && n >= 0 && (d.carritos > 0 || n === 0))) &&
    (d.con_celular == null || d.con_celular <= d.carritos));
}

const reportsUrl = 'https://analyticsdata.googleapis.com/v1beta/properties/' + GA_PROPERTY + ':batchRunReports';
const searchUrl = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(PROPERTY) + '/searchAnalytics/query';
const eventFilter = { filter: { fieldName: 'eventName', inListFilter: { values: Object.keys(events) } } };
const contactFilter = { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: 'whatsapp_click' } } };
const readable = label => typeof label === 'string' && label.length > 0 && label.length <= 160 &&
  !/[<>\r\n@?#]|\d{8}/.test(label);
const top = (rows, metric, limit = 100) => rows.sort((a, b) => b.metrics[metric] - a.metrics[metric]).slice(0, limit);

function group(row) {
  const id = row.sessionCampaignName.toLowerCase(), channel = row.sessionDefaultChannelGroup.toLowerCase();
  if (id === 'volante_v1' || id === 'oficinas') return id;
  if (channel === 'direct') return 'direct';
  return ['(not set)', 'unassigned', ''].includes(channel) ? 'unknown' : 'other';
}

function rowsOf(report, spec) {
  const meta = report.metadata ?? {}, rows = report.rows ?? [];
  if (meta.subjectToThresholding || meta.dataLossFromOtherRow || meta.samplingMetadatas?.length ||
      meta.samplingMetadata || Number(report.rowCount ?? 0) > rows.length) throw Error('incomplete');
  const dimensions = report.dimensionHeaders.map(h => h.name);
  if (!dimensions.includes('dateRange') || !spec.dimensions.every(d => dimensions.includes(d.name)) ||
      !spec.metrics.every((m, i) => report.metricHeaders[i]?.name === m.name)) throw Error('schema');
  return rows.map(row => {
    const result = Object.fromEntries(dimensions.map((name, i) => [name, row.dimensionValues[i].value]));
    spec.metrics.forEach(({ name }, i) => {
      const raw = row.metricValues[i]?.value;
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) throw Error('number');
      result[name] = Number(raw);
    });
    return result;
  });
}

// Use the remaining four slots of the third GA4 batch for the Monday report.
// Keep the rolling detail and Search Console on their own processing cutoff.
export async function loadGoogle(providerToken, today, signal, send = fetch) {
  const periods = windows(today);
  const weeks = closedWeeks(today);
  if (!providerToken) return { periods, weeks, ga: 'sin permiso', search: 'sin permiso' };
  async function post(url, data) {
    const res = await send(url, {
      method: 'POST', headers: { Authorization: 'Bearer ' + providerToken, 'Content-Type': 'application/json' },
      credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]), body: JSON.stringify(data),
    });
    if (!res.ok) throw Error([401, 403].includes(res.status) ? 'sin permiso' : 'no disponible');
    return res.json();
  }
  const ranges = list => list.map(({ from, to }, i) => ({ name: 'p' + i, startDate: from, endDate: to }));
  const sources = periods.map(() => ({ daily: new Map(), campaigns: new Map() }));
  const specs = [], weekly = [];
  const sameWeek = weeks[0].to === periods[0].to;
  function define(dimensions, metrics, consume, dimensionFilter, includeWeek = false) {
    const query = {
      dateRanges: ranges(periods), dimensions: dimensions.map(name => ({ name })), metrics: metrics.map(name => ({ name })),
      dimensionFilter, limit: '10000',
    };
    specs.push({ consume, query, target: periods });
    if (includeWeek && !sameWeek) weekly.push({ consume, query: { ...query, dateRanges: ranges(weeks) }, target: weeks });
  }
  const add = (map, key, metric, count) => {
    const item = map.get(key) ?? {};
    item[metric] = (item[metric] ?? 0) + count;
    map.set(key, item);
  };
  define([], ['activeUsers', 'totalUsers', 'sessions', 'screenPageViews', 'engagedSessions'], (p, r) => {
    Object.assign(p.ga4, { users: r.activeUsers, totalUsers: r.totalUsers, sessions: r.sessions, pageViews: r.screenPageViews, engagedSessions: r.engagedSessions });
  }, undefined, true);
  define(['eventName'], ['eventCount'], (p, r) => {
    if (Object.hasOwn(events, r.eventName)) p.ga4[events[r.eventName]] = r.eventCount;
  }, eventFilter, true);
  define([], ['sessions'], (p, r) => { p.ga4.contactSessions = r.sessions; }, contactFilter, true);
  define(['date'], ['sessions'], (_, r, s) => add(s.daily, r.date, 'sessions', r.sessions));
  define(['date', 'eventName'], ['eventCount'], (_, r, s) => {
    if (Object.hasOwn(events, r.eventName)) add(s.daily, r.date, events[r.eventName], r.eventCount);
  }, eventFilter);
  const campaignDims = ['sessionCampaignName', 'sessionDefaultChannelGroup'];
  define(campaignDims, ['sessions'], (_, r, s) => add(s.campaigns, group(r), 'sessions', r.sessions));
  define([...campaignDims, 'eventName'], ['eventCount'], (_, r, s) => {
    if (Object.hasOwn(events, r.eventName)) add(s.campaigns, group(r), events[r.eventName], r.eventCount);
  }, eventFilter);
  for (const [name, dim, metric, alias] of [
    ['channels', 'sessionDefaultChannelGroup', 'sessions', 'sessions'],
    ['devices', 'deviceCategory', 'sessions', 'sessions'],
    ['pages', 'pagePath', 'screenPageViews', 'pageViews'],
  ]) {
    define([dim], [metric], (p, r) => {
      if (readable(r[dim])) (p[name] ??= []).push({ label: r[dim], metrics: { [alias]: r[metric] } });
    }, undefined, name === 'channels');
  }
  define(['city', 'region', 'country'], ['sessions', 'activeUsers'], (p, r) => {
    const region = r.region + ' · ' + r.country;
    if (r.sessions < 5 || r.city === '(not set)' || !readable(r.city) || !readable(region)) return;
    const coords = r.country === 'Argentina' && local.get(r.city.toLowerCase());
    (p.geo ??= []).push({ city: r.city, region, sessions: r.sessions, users: r.activeUsers,
      ...(coords ? { lat: coords[0], lon: coords[1] } : {}) });
  });
  const errors = { ga: [], search: [] };
  for (const p of [...periods, ...weeks]) p.ga4 = {};
  async function batch(chunk) {
    try {
      const response = await post(reportsUrl, { requests: chunk.map(s => s.query) });
      chunk.forEach((spec, index) => {
        try {
          for (const row of rowsOf(response.reports[index], spec.query)) {
            const i = spec.query.dateRanges.findIndex(d => d.name === row.dateRange);
            if (i < 0) throw Error('range');
            spec.consume(spec.target[i], row, spec.target === periods ? sources[i] : undefined);
          }
        } catch { errors.ga.push('incompleto'); }
      });
    } catch (err) { errors.ga.push(err.message); }
  }
  async function search(from, to, i) {
    try {
      const { rows = [] } = await post(searchUrl, {
        startDate: from, endDate: to, dimensions: i == null ? ['date'] : [], type: 'web', dataState: 'final', rowLimit: 100,
      });
      if (i == null) {
        for (const row of rows) {
          const date = row.keys[0];
          for (const [n, p] of periods.entries()) {
            if (date >= p.from && date <= p.to) add(sources[n].daily, date.replaceAll('-', ''), 'clicks', row.clicks);
          }
        }
      } else if (rows.length) {
        const { clicks, impressions, ctr, position } = rows[0];
        if (![clicks, impressions].every(n => Number.isSafeInteger(n) && n >= 0) ||
            clicks > impressions || !Number.isFinite(ctr) || ctr < 0 || ctr > 1 ||
            !Number.isFinite(position) || position < 1) throw Error('incompleto');
        periods[i].gsc = { clicks, impressions, ctr, position };
      }
    } catch (err) { errors.search.push(err.message); }
  }
  await Promise.all([
    batch(specs.slice(0, 5)), batch(specs.slice(5, 10)), batch([...specs.slice(10), ...weekly]),
    ...periods.map((p, i) => search(p.from, p.to, i)), search(periods[3].from, periods[0].to),
  ]);
  const reportWeeks = sameWeek ? periods.slice(0, 2) : weeks;
  for (const p of [...periods, ...weeks]) {
    if (p.ga4.contactSessions > p.ga4.sessions || p.ga4.contactSessions > p.ga4.whatsappClicks) { delete p.ga4.contactSessions; errors.ga.push('incompleto'); }
    if (p.channels) p.channels = top(p.channels, 'sessions');
  }
  for (const [i, p] of periods.entries()) {
    p.campaigns = Array.from(sources[i].campaigns, ([id, metrics]) => ({ id, metrics }));
    p.daily = Array.from(sources[i].daily, ([d, metrics]) => ({
      date: d.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), metrics,
    })).filter(d => d.date >= p.from && d.date <= p.to).sort((a,b) => a.date.localeCompare(b.date));
    if (p.geo) p.geo = p.geo.sort((a,b) => b.sessions - a.sessions).slice(0, 500);
    if (p.pages) p.pages = top(p.pages, 'pageViews');
    if (p.devices) p.devices = top(p.devices, 'sessions');
  }
  function status(ok, missing, failures) {
    if (ok) return failures.length || missing ? 'parcial' : 'actualizado';
    return failures.includes('sin permiso') ? 'sin permiso' : failures.length ? 'no disponible' : 'sin datos';
  }
  return {
    periods: parseReport({ schema: 'lc-web-metrics-v2', property: PROPERTY, gaProperty: GA_PROPERTY, periods }),
    weeks: parseReport({ schema: 'lc-web-metrics-v2', property: PROPERTY, gaProperty: GA_PROPERTY, periods: reportWeeks }),
    ga: status([...periods, ...reportWeeks].some(p => p.ga4.sessions != null),
      [...periods, ...reportWeeks].some(p => p.ga4.sessions == null), errors.ga),
    search: status(periods.some(p => p.gsc), periods.some(p => !p.gsc), errors.search),
  };
}
