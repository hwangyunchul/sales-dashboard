// realtime.js — 다른 브라우저의 저장을 새로고침 없이 반영한다.
//   * 저장 직후: 내 화면도 같은 경로로 다시 읽어 일관성을 맞춘다(markLocalWrite).
//   * 구독이 끊기면: 재구독 + 재조회. 화면이 다시 보이면(focus/visibility) 재조회.
//   * 90초 동안 이벤트가 없고 연결도 아니면 워치독이 채널을 재생성한다.
export const TABLES = ['companies', 'company_logs', 'activities', 'todos', 'company_memos', 'resources', 'comments', 'monthly_issues', 'weekly_reports'];

export function createRealtime(client, { onChange, onStatus } = {}) {
  let channel = null;
  let lastEvent = Date.now();
  let closed = false;

  const status = (s) => { try { onStatus && onStatus(s); } catch (_) {} };
  const refresh = (reason) => { try { onChange && onChange(reason); } catch (_) {} };

  function connect() {
    if (closed) return;
    if (channel) { try { client.removeChannel(channel); } catch (_) {} }
    channel = client.channel('sales-dashboard');
    for (const table of TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
        lastEvent = Date.now();
        refresh({ table: payload.table, eventType: payload.eventType });
      });
    }
    channel.subscribe((s) => {
      status(s);
      if (s === 'SUBSCRIBED') refresh({ reason: 'resubscribed' });   // 놓친 변경을 다시 읽는다
      if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') setTimeout(connect, 3000);
    });
  }

  connect();

  const onVisible = () => { if (document.visibilityState === 'visible') refresh({ reason: 'visible' }); };
  const onFocus = () => refresh({ reason: 'focus' });
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onFocus);
  window.addEventListener('online', () => { connect(); refresh({ reason: 'online' }); });

  const timer = setInterval(() => {
    if (!channel) return;
    if (channel.state !== 'joined' || Date.now() - lastEvent > 90_000) connect();
  }, 60_000);

  return {
    markLocalWrite() { lastEvent = Date.now(); refresh({ reason: 'local-write' }); },
    stop() {
      closed = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      if (channel) { try { client.removeChannel(channel); } catch (_) {} }
    }
  };
}
