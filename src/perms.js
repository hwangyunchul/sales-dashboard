// perms.js — 역할 판단은 한 곳에서만. 화면은 이 함수들만 보고 버튼을 켜고 끈다.
// (서버 RLS 와 별개로 화면에서 먼저 숨긴다. 실제 차단은 DB 가 한다.)
export const ROLE = { EDITOR: 'editor', MENTOR: 'mentor', VIEWER: 'viewer' };

// 전체 편집: 업체·금액·기록·할 일·자료 — 편집자만
export const canEdit = (role) => role === ROLE.EDITOR;
export const canManageMembers = (role) => role === ROLE.EDITOR;

// 댓글: 멘토와 편집자. 열람 전용 역할은 불가
export const canComment = (role) => role === ROLE.EDITOR || role === ROLE.MENTOR;

// 화면 모드: 멘토는 '보고 + 댓글' 모드로 자동 진입
export function modeOf(role) {
  if (role === ROLE.EDITOR) return 'editor';
  if (role === ROLE.MENTOR) return 'mentor';
  return 'viewer';
}

export function canDeleteComment(role, userId, comment) {
  if (role === ROLE.EDITOR) return true;
  return canComment(role) && comment && comment.created_by === userId;
}

// 로그인 게이트 통과 조건: 승인된 회원만
export function gateStatus({ sessionUser, member }) {
  if (!sessionUser) return 'signed_out';          // 로그인 필요
  if (!member) return 'not_invited';               // 초대되지 않은 계정
  if (member.status === 'invited') return 'pending'; // 초대는 받았고 승인 대기
  if (member.status === 'blocked') return 'blocked';
  return 'ready';
}

export const MODE_LABEL = { editor: '전체 편집', mentor: '보고 + 댓글', viewer: '열람 전용' };
