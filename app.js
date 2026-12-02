// app.js — 로그인 게이트 → 역할에 맞는 화면 → Realtime 반영
import { createApi, ConflictError } from './src/api.js';
import { createSession } from './src/session.js';
import { createRealtime } from './src/realtime.js';
import { modeOf, gateStatus } from './src/perms.js';
import { renderGate, renderHeader, renderHome, renderCompanyDetail, renderConflict, renderError } from './src/view.js';

const root = document.getElementById('app');
const cfg = window.__SB_CONFIG__ || {};
const configured = cfg.url && cfg.key && !String(cfg.url).startsWith('__') && !String(cfg.key).startsWith('__');

let client = null, api = null, session = null, realtime = null;
let member = null, mode = 'viewer', view = { name: 'home' }, connStatus = 'connecting';

function paint(html) { root.innerHTML = html; }

async function boot() {
  if (!configured) { paint(renderGate('config_missing')); return; }
  const { createClient } = await import(cfg.sdk);
  client = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  api = createApi(client);
  session = createSession(client);

  bindActionsOnce();
  session.onChange(async (s) => { if (!s) { stopRealtime(); member = null; showGate(); } else { await enter(s.user.id); } });
  const s = await session.current();
  if (!s) { showGate(); return; }
  await enter(s.user.id);
}

function showGate() {
  const state = 'signed_out';
  paint(renderGate(state));
  const form = root.querySelector('#signin');
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = form.email.value.trim(), password = form.password.value;
    try {
      const s = await session.signIn(email, password);
      await enter(s.user.id);
    } catch (err) {
      paint(renderGate('signed_out') + renderError({ message: friendlyAuth(err) }));
      bindGateForm();
    }
  });
}

function bindGateForm() {
  const form = root.querySelector('#signin');
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const s = await session.signIn(form.email.value.trim(), form.password.value); await enter(s.user.id); }
    catch (err) { paint(renderGate('signed_out') + renderError({ message: friendlyAuth(err) })); bindGateForm(); }
  });
}

function friendlyAuth(err) {
  const m = String(err?.message || '');
  if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않습니다.';
  if (/Email not confirmed/i.test(m)) return '초대 메일의 확인 링크를 먼저 눌러 주세요.';
  return m || '로그인에 실패했습니다.';
}

async function enter(uid) {
  try {
    member = await api.me(uid);
    const state = gateStatus({ sessionUser: true, member });
    if (state !== 'ready') { paint(renderGate(state, { email: member?.email })); return; }
    mode = modeOf(member.role);
    await render();
    startRealtime();
  } catch (err) {
    paint(renderError(err));
  }
}

async function render() {
  const body = view.name === 'company'
    ? renderCompanyDetail(await api.company(view.id), member.role, member.id)
    : renderHome(await api.home(), member.role);
  paint(renderHeader(member, mode, connStatus) + `<main class="wrap">${body}</main>`);
  if (view.name === 'company') {
    const editBtn = root.querySelector('[data-action="edit-company"]');
    if (editBtn) editBtn.addEventListener('click', () => {
      const f = root.querySelector('#edit-company'); if (f) f.hidden = false;
    });
    const form = root.querySelector('#edit-company');
    if (form) form.addEventListener('submit', onSaveCompany);
    const cf = root.querySelector('#add-comment');
    if (cf) cf.addEventListener('submit', onAddComment);
  }
}

let actionsBound = false;
function bindActionsOnce() {
  if (actionsBound) return;
  actionsBound = true;
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'sign-out') { await session.signOut(); return; }
    if (action === 'open-company') { view = { name: 'company', id: el.dataset.id }; await render(); return; }
    if (action === 'close-company') { view = { name: 'home' }; await render(); return; }
    if (action === 'cancel-edit') { const f = root.querySelector('#edit-company'); if (f) f.hidden = true; return; }
    if (action === 'reload') { await render(); return; }
    if (action === 'delete-comment') {
      await client.from('comments').delete().eq('id', el.dataset.id);   // 권한은 DB가 판단
      await render(); return;
    }
  });
}

async function onSaveCompany(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const patch = {
    name: form.name.value.trim(),
    status: form.status.value,
    contract_amount: form.contract_amount.value === '' ? null : Number(form.contract_amount.value)
  };
  try {
    await api.saveCompany(form.dataset.id, patch, Number(form.dataset.version));
    if (realtime) realtime.markLocalWrite();
    await render();
  } catch (err) {
    if (err instanceof ConflictError) { paint(renderConflict(err)); await render(); }
    else paint(renderError(err));
  }
}

async function onAddComment(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const body = form.body.value.trim();
  if (!body) return;
  try {
    await api.addComment(form.dataset.id, body);
    if (realtime) realtime.markLocalWrite();
    form.reset();
    await render();
  } catch (err) { paint(renderError(err)); }
}

function startRealtime() {
  if (realtime) return;
  realtime = createRealtime(client, {
    onChange: async () => { if (member) await render(); },     // 저장·재연결·포커스 모두 재조회
    onStatus: (s) => {
      connStatus = s;
      const el = root.querySelector('[data-conn]');
      if (el) { el.dataset.conn = s; el.textContent = s === 'SUBSCRIBED' ? '실시간 연결됨' : '연결 중…'; }
    }
  });
}
function stopRealtime() { if (realtime) { realtime.stop(); realtime = null; } }

boot().catch((err) => paint(renderError(err)));
