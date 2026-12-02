// view.js — 화면 조각을 만드는 순수 함수들. DOM·네트워크를 모르므로 테스트하기 쉽다.
import { canEdit, canComment, canDeleteComment, MODE_LABEL, gateStatus } from './perms.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '원');
const dt = (v) => (v ? String(v).slice(0, 10) : '-');

// ── 설정/로그인 게이트 ─────────────────────────────────────────────
export const CONFIG_HELP =
  '이 화면을 쓰려면 두 값만 있으면 됩니다: ① Project URL ② publishable(anon) key. ' +
  '두 값은 공개되어도 안전한 값입니다(권한은 DB가 판단). ' +
  'service_role 키와 비밀번호는 절대 알려주지 마세요 — 이 화면은 그 값을 요청하지 않습니다.';

export function renderGate(state, info = {}) {
  if (state === 'config_missing') {
    return `<section class="card gate">
      <h1>설정이 필요합니다</h1>
      <p>${esc(CONFIG_HELP)}</p>
      <pre class="snippet">site/config.js
url: '__SUPABASE_URL__'
key: '__SUPABASE_PUBLISHABLE_KEY__'</pre>
    </section>`;
  }
  if (state === 'signed_out') {
    return `<section class="card gate">
      <h1>영업 관리 대시보드</h1>
      <p>초대받은 팀원만 로그인할 수 있습니다.</p>
      <form id="signin">
        <label>이메일<input id="email" type="email" autocomplete="username" required></label>
        <label>비밀번호<input id="password" type="password" autocomplete="current-password" required></label>
        <button type="submit">로그인</button>
      </form>
      <p class="hint">초대 메일을 받지 못했다면 관리자에게 요청하세요. 초대 링크로 들어왔다면 먼저 비밀번호를 설정합니다.</p>
    </section>`;
  }
  if (state === 'pending') {
    return `<section class="card gate"><h1>승인 대기 중</h1>
      <p>${esc(info.email ?? '')} 계정은 초대는 받았지만 아직 승인되지 않았습니다. 관리자가 승인하면 바로 열립니다.</p></section>`;
  }
  if (state === 'not_invited') {
    return `<section class="card gate"><h1>초대되지 않은 계정</h1>
      <p>이 계정은 이 대시보드의 명부에 없습니다. 관리자에게 초대를 요청하세요.</p></section>`;
  }
  if (state === 'blocked') {
    return `<section class="card gate"><h1>접근이 차단되었습니다</h1>
      <p>관리자에게 문의하세요.</p></section>`;
  }
  return '';
}

// ── 머리말 ────────────────────────────────────────────────────────
export function renderHeader(member, mode, status) {
  const name = esc(member?.display_name || member?.email || '');
  return `<header class="bar">
    <div class="who"><strong>${name}</strong>
      <span class="badge role-${esc(mode)}">${esc(MODE_LABEL[mode] || mode)}</span></div>
    <div class="right"><span class="conn" data-conn="${esc(status)}">${status === 'SUBSCRIBED' ? '실시간 연결됨' : '연결 중…'}</span>
      <button type="button" class="ghost" data-action="sign-out">로그아웃</button></div>
  </header>`;
}

// ── 홈 ────────────────────────────────────────────────────────────
export function renderHome({ kpi = {}, companies = [], todos = [] } = {}, role) {
  const cards = [
    ['업체', kpi.company_count ?? companies.length],
    ['계약', kpi.contract_count ?? 0],
    ['계약 금액', won(kpi.contract_amount)],
    ['진행 중', kpi.in_progress_count ?? 0],
    ['열린 할 일', kpi.todo_open ?? todos.length],
    ['댓글', kpi.comment_count ?? 0]
  ];
  const goalN = 3, goalWon = 3000000;
  const n = Number(kpi.contract_count ?? 0), w = Number(kpi.contract_amount ?? 0);
  const pct = (a, b) => Math.max(0, Math.min(100, Math.round((a / b) * 100)));
  return `<section class="kpis">${cards.map(([k, v]) =>
    `<div class="kpi"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</section>
  <section class="card goal">
    <h2>계약 목표 <small>${goalN}건 · ${won(goalWon)}</small></h2>
    <div class="bar"><span>건수</span><div class="track"><i style="width:${pct(n, goalN)}%"></i></div><b>${n} / ${goalN}건</b></div>
    <div class="bar"><span>금액</span><div class="track"><i style="width:${pct(w, goalWon)}%"></i></div><b>${won(w)} / ${won(goalWon)}</b></div>
  </section>
  <section class="card">
    <h2>업체 <small>${companies.length}곳</small></h2>
    <ul class="list" id="company-list">${companies.map((c) => `
      <li data-company="${esc(c.id)}">
        <button type="button" class="link" data-action="open-company" data-id="${esc(c.id)}">
          <strong>${esc(c.name)}</strong>
          <span class="meta">${c.grade ? `[${esc(c.grade)}] ` : ''}${esc(c.db_source ?? '')} · ${esc(c.status)} · ${esc(c.region ?? '')} ${esc(c.region_dong ?? '')}
            · 댓글 ${Number(c.comment_count || 0)}</span>
        </button>
      </li>`).join('') || '<li class="empty">업체가 없습니다</li>'}</ul>
  </section>`;
}

// ── 업체 상세 ─────────────────────────────────────────────────────
export function renderCompanyDetail({ company, logs = [], activities = [], comments = [] } = {}, role, userId) {
  if (!company) return '<section class="card"><p>업체를 찾을 수 없습니다.</p></section>';
  return `<section class="card">
    <div class="detail-head">
      <h2>${esc(company.name)} <span class="pill">${esc(company.status)}</span></h2>
      <div class="head-actions">
        <button type="button" class="ghost" data-action="close-company">목록</button>
        ${canEdit(role) ? `<button type="button" data-action="edit-company" data-id="${esc(company.id)}">정보 수정</button>` : ''}
      </div>
    </div>
    <dl class="facts">
      <div><dt>등급</dt><dd>${esc(company.grade ?? '-')}</dd></div>
      <div><dt>DB 구분</dt><dd>${esc(company.db_source ?? '-')}</dd></div>
      <div><dt>지역</dt><dd>${esc(company.region ?? '-')} ${esc(company.region_dong ?? '')}</dd></div>
      <div><dt>대표</dt><dd>${esc(company.ceo ?? '-')}</dd></div>
      <div><dt>연락처</dt><dd>${esc(company.phone ?? '-')}</dd></div>
      <div><dt>이슈</dt><dd>${esc((company.issues || []).join(', ') || '-')}</dd></div>
      ${company.status === '계약완료' ? `<div><dt>계약 금액</dt><dd>${won(company.contract_amount)}</dd></div>` : ''}
    </dl>
    ${canEdit(role) ? `<form id="edit-company" data-id="${esc(company.id)}" data-version="${esc(company.version)}" hidden>
      <label>업체명<input name="name" value="${esc(company.name)}" required></label>
      <label>상태<select name="status">${['신규', '진행중', '계약완료', '보류'].map((s) =>
        `<option ${s === company.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label>계약금액 <small>계약완료 업체만 합계 반영</small><input name="contract_amount" inputmode="numeric" value="${esc(company.contract_amount ?? '')}"></label>
      <div class="row"><button type="submit">저장</button>
        <button type="button" class="ghost" data-action="cancel-edit">취소</button></div>
    </form>` : ''}
    <h3>진행 기록</h3>
    <ul class="timeline">${logs.map((l) => `<li><time>${dt(l.log_date)}</time> ${esc(l.content)}</li>`).join('') || '<li class="empty">기록 없음</li>'}</ul>
    <h3>활동</h3>
    <ul class="timeline">${activities.map((a) => `<li><time>${dt(a.act_date)}</time> ${a.act_type === 'meeting' ? '미팅' : '전화'} · ${esc(a.content ?? '')}</li>`).join('') || '<li class="empty">활동 없음</li>'}</ul>
    <h3>댓글 <small>${comments.length}</small></h3>
    <ul class="comments">${comments.map((c) => `<li data-comment="${esc(c.id)}">
      <div class="c-head"><strong>${esc(c.author_name)}</strong>
        <span class="badge role-${esc(c.author_role)}">${esc(MODE_LABEL[c.author_role] || c.author_role)}</span>
        <time>${dt(c.created_at)}</time>
        ${canDeleteComment(role, userId, c) ? `<button type="button" class="ghost tiny" data-action="delete-comment" data-id="${esc(c.id)}">삭제</button>` : ''}
      </div>
      <p>${esc(c.body)}</p></li>`).join('') || '<li class="empty">아직 댓글이 없습니다</li>'}</ul>
    ${canComment(role) ? `<form id="add-comment" data-id="${esc(company.id)}">
      <label class="sr">댓글</label>
      <textarea name="body" rows="2" maxlength="4000" placeholder="진행사항을 남겨 주세요" required></textarea>
      <div class="row"><button type="submit">댓글 등록</button>
        <span class="hint">${role === 'mentor' ? '멘토는 댓글만 등록할 수 있습니다.' : ''}</span></div>
    </form>` : '<p class="hint">이 화면은 열람 전용입니다.</p>'}
  </section>`;
}

// ── 오류/안내 ─────────────────────────────────────────────────────
export function renderConflict(conflict) {
  return `<div class="notice warn" role="alert">
    다른 곳에서 먼저 수정되었습니다. 최신 내용을 다시 불러왔습니다 — 비교 후 다시 저장해 주세요.
    <button type="button" class="ghost tiny" data-action="reload">다시 불러오기</button>
    <small>${esc(conflict && conflict.message ? conflict.message : '')}</small>
  </div>`;
}
export function renderError(err) {
  return `<div class="notice error" role="alert">${esc(err?.message || String(err))}</div>`;
}
export { gateStatus };
