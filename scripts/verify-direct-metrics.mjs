import assert from 'node:assert/strict';
import { startGoogle, takeGoogleCode, historyUrl, metricsUrl } from '../tools/precios-local/history-google.js';
import { loadGoogle, windows, cartTotals, validDays } from '../tools/precios-local/metrics-direct.js';

const tab = new Map();
const storage = { setItem: (k,v) => tab.set(k,v), getItem: k => tab.get(k), removeItem: k => tab.delete(k) };
for (const view of ['history','metrics','carts']) {
  const url = new URL(await startGoogle('https://auth.invalid',storage,view));
  const back = view === 'history' ? historyUrl : metricsUrl;
  assert.equal(url.searchParams.get('redirect_to'),back);
  const scopes = url.searchParams.get('scopes');
  if (view === 'metrics') assert.deepEqual(scopes.split(' '), [
    'https://www.googleapis.com/auth/analytics.readonly', 'https://www.googleapis.com/auth/webmasters.readonly',
  ]);
  else assert.equal(scopes,null);
  const result = takeGoogleCode(new URL(back+'?code=test'),storage);
  if (view !== 'history') assert.equal(result.googleReports,view === 'metrics');
  assert.equal(tab.size,0);
}
assert.deepEqual(windows('2027-01-04').map(p=>p.from),['2026-12-26','2026-12-19','2026-12-05','2026-11-07']);
const days=[{dia:'2026-12-19',carritos:0},{dia:'2026-12-18',carritos:1},{dia:'2026-12-17',carritos:2}];
assert.ok(validDays(days));
assert.ok(!validDays([days[0],days[2]]));
assert.equal(cartTotals(days,'2026-12-17','2026-12-19'),null);
assert.equal(cartTotals(days,'2026-12-18','2026-12-19'),1);
assert.equal(cartTotals(days,'2026-12-19','2026-12-19'),0);

const values = {activeUsers:18,sessions:25,screenPageViews:40,engagedSessions:12,eventCount:9};
const labels = {eventName:'whatsapp_click',date:'20270101',sessionCampaignName:'volante_v1',
  sessionDefaultChannelGroup:'Offline',city:'Tigre',region:'Buenos Aires',country:'Argentina',deviceCategory:'mobile',pagePath:'/menu'};
let count=0, mode='ok';
function ga(spec) {
  const dimensions = spec.dimensions.map(d=>d.name);
  const report = { dimensionHeaders:[...spec.dimensions,{name:'dateRange'}],metricHeaders:spec.metrics,
    rowCount:4,rows:spec.dateRanges.map(range=>({
      dimensionValues:[...dimensions.map(name=>({value:name==='date'?range.endDate.replaceAll('-',''):labels[name]})),{value:range.name}],
      metricValues:spec.metrics.map(m=>({value:String(spec.dimensionFilter && m.name==='sessions'?6:values[m.name])})),
    })),
  };
  if (mode==='partial' && dimensions.includes('city')) report.metadata={subjectToThresholding:true};
  return report;
}
async function fake(url, init) {
  count++;
  assert.equal(init.headers.Authorization,'Bearer ephemeral');
  assert.equal(init.redirect,'error');
  const body = JSON.parse(init.body);
  if (url==='https://analyticsdata.googleapis.com/v1beta/properties/558313622:batchRunReports') {
    assert.ok(body.requests.length<=5);
    if(mode==='denied')return new Response(null,{status:403});
    return Response.json({reports:body.requests.map(ga)});
  }
  assert.equal(url,'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Alacoloradacocina.com.ar/searchAnalytics/query');
  assert.equal(body.dataState,'final');
  assert.ok(!body.dimensions.includes('query'));
  return Response.json({rows:body.dimensions.length?[{keys:['2027-01-01'],clicks:4}]:[{clicks:8,impressions:20,ctr:.4,position:6}]});
}
const read=()=>loadGoogle('ephemeral','2027-01-04',new AbortController().signal,fake);
const full=await read(), p=full.periods[0];
assert.equal(count,8);
assert.equal(full.ga,'actualizado');
assert.equal(full.search,'actualizado');
assert.equal(p.ga4.sessions,25);
assert.equal(p.ga4.whatsappClicks,9);
assert.equal(p.ga4.contactSessions,6);
assert.equal(p.geo[0].city,'Tigre');
assert.ok(p.geo[0].lat);
assert.equal(p.daily[0].metrics.clicks,4);
assert.equal(p.campaigns[0].id,'volante_v1');
assert.equal(p.campaigns[0].metrics.whatsappClicks,9);
assert.equal(p.gsc.clicks,8);
assert.equal(p.sales,undefined);
mode='denied';
const denied=await read();
assert.equal(denied.ga,'sin permiso');
assert.equal(denied.periods[0].ga4.sessions,undefined);
assert.equal(denied.periods[0].gsc.clicks,8);
mode='partial';
const partial=await read();
assert.equal(partial.ga,'parcial');
assert.equal(partial.periods[0].geo,undefined);
assert.equal(partial.periods[0].ga4.sessions,25);
console.log('OK: Google directo, permisos separados, 7/28 días, fuentes parciales, cobertura de carritos y clics vs. sesiones.');
