// La sesión de cuenta es independiente de las operaciones anónimas de la central.
// Solo se usa la clave publicable existente. No se guardan credenciales ni tokens.
const AUTH = 'https://gwvaixuymtctmzrfoewl.supabase.co/auth/v1';
const KEY = 'sb_publishable_7N_w5yr54EyyPzs5nwfkqA_h8I5vbvl';
const $ = id => document.getElementById(id);
const form = $('lc-login'), email = $('lc-email'), password = $('lc-password');
const submit = $('lc-submit'), status = $('lc-login-status'), session = $('lc-session');
const user = $('lc-user'), logout = $('lc-logout');
let token = null;
let expiresAt = 0;
let timer;
async function auth(path, options = {}) {
  const { accessToken, body, method = 'GET' } = options;
  const headers = { apikey: KEY, 'Content-Type': 'application/json' };
  if (accessToken) headers.Authorization = 'Bearer ' + accessToken;
  const response = await fetch(AUTH + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('auth_failed');
  if (response.status === 204) return null;
  const raw = await response.text();
  return raw ? JSON.parse(raw) : null;
}
function reset(message) {
  clearTimeout(timer);
  token = null;
  expiresAt = 0;
  user.textContent = '';
  session.hidden = true;
  form.hidden = false;
  password.value = '';
  submit.disabled = false;
  status.textContent = message;
}
function expire() {
  if (token && Date.now() >= expiresAt) reset('La sesión venció. Ingresá nuevamente.');
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled || token) return;
  const address = email.value.trim();
  const secret = password.value;
  password.value = '';
  submit.disabled = true;
  status.textContent = 'Verificando identidad…';
  try {
    const result = await auth('/token?grant_type=password', { method:'POST', body:{email:address,password:secret} });
    if (!result?.access_token || !Number.isFinite(result.expires_in) || result.expires_in <= 0) throw new Error('invalid_session');
    const identity = await auth('/user', { accessToken:result.access_token });
    if (!identity?.id || !identity.email || !identity.email_confirmed_at) throw new Error('unverified_identity');
    token = result.access_token;
    expiresAt = Date.now() + result.expires_in * 1000;
    user.textContent = identity.email;
    form.hidden = true;
    session.hidden = false;
    status.textContent = 'Identidad confirmada. Los permisos de La Colorada se asignarán por separado.';
    timer = setTimeout(expire, Math.min(result.expires_in * 1000, 2147483647));
  } catch {
    reset('No se pudo iniciar sesión. Verificá tus datos y que la cuenta esté confirmada.');
  }
});
logout.addEventListener('click', async () => {
  const active = token;
  logout.disabled = true;
  reset('Cerrando sesión…');
  try {
    if (active) await auth('/logout?scope=local', { method:'POST', accessToken:active });
    status.textContent = 'Sesión cerrada.';
  } catch {
    status.textContent = 'Sesión local cerrada. No se pudo confirmar el cierre en el servidor.';
  } finally {
    logout.disabled = false;
  }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) expire(); });
window.addEventListener('pagehide', () => { if (token) reset('Ingresá para identificarte.'); });
$('lc-copy').addEventListener('click', async () => {
  const field = $('lc-mcp-url');
  try {
    await navigator.clipboard.writeText(field.value);
    $('lc-copy-status').textContent = 'URL copiada.';
  } catch {
    field.focus(); field.select();
    $('lc-copy-status').textContent = 'Seleccioná y copiá la URL manualmente.';
  }
});
submit.disabled = false;
status.textContent = 'Ingresá para identificarte. No se crean cuentas nuevas desde esta pantalla.';
