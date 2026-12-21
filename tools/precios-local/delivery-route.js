const DELIVERY_ORIGIN = 'Blanco Encalada 2229, Beccar, San Isidro, Buenos Aires, Argentina';
const foldAddress = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const isPickup = a => /^(retira|retiro|mostrador)(\b|$)/i.test(a);
function deliveryDistrict(address) {
  const a=foldAddress(address);
  if (/capital federal|\bcaba\b|ciudad autonoma/.test(a)) return null;
  if (/\bsan fernando\b|\bvirreyes\b|\bvictoria\b/.test(a)) return 'San Fernando';
  if (/\btigre\b|\bdon torcuato\b|\bgeneral pacheco\b/.test(a)) return 'Tigre';
  if (/\bvicente lopez\b|\bolivos\b|\bla lucila\b|\bmunro\b|\bflorida\b/.test(a)) return 'Vicente López';
  return 'San Isidro';
}
function scopedAddress(raw) {
  if (/buenos aires|argentina/i.test(raw)) return raw;
  const district=deliveryDistrict(raw);
  return raw+(district?', '+district+', Provincia de Buenos Aires, Argentina':', Argentina');
}
function deliveryMapsLink(address,placeId) {
  const q=new URLSearchParams({api:'1',origin:DELIVERY_ORIGIN,destination:scopedAddress(address),travelmode:'driving'});
  if(placeId) q.set('destination_place_id',placeId);
  return 'https://www.google.com/maps/dir/?'+q;
}
