// api.js — 화면이 쓰는 유일한 데이터 통로.
// 쓰기는 RPC(save_company / save_todo / save_resource / add_comment)로만 보내고 기대 버전을 함께 넘긴다.
export class ConflictError extends Error {
  constructor(message, current) { super(message); this.name = 'ConflictError'; this.current = current || null; }
}

function mapError(error) {
  const code = error && (error.code || error.details);
  const msg = String((error && (error.message || error.error_description)) || '');
  if (code === '40001' || /VERSION_CONFLICT|VERSION_REQUIRED/.test(msg)) {
    return new ConflictError(msg || '다른 곳에서 먼저 수정되었습니다');
  }
  return error;
}

export function createApi(client) {
  const one = async (q) => { const { data, error } = await q; if (error) throw mapError(error); return data; };

  return {
    // 내 명부 행만 읽는다. (편집자는 RLS 로 전체가 보이므로 id 로 반드시 좁힌다)
    async me(uid) {
      const rows = await one(client.from('members').select('id,email,display_name,role,status').eq('id', uid).limit(1));
      return (rows && rows[0]) || null;
    },
    async home() {
      const [kpi, companies, todos] = await Promise.all([
        one(client.from('v_home_kpi').select('*').limit(1)),
        one(client.from('v_company_overview').select('*').order('name')),
        one(client.from('todos').select('*').eq('done', false).order('todo_date').limit(50))
      ]);
      return { kpi: (kpi && kpi[0]) || {}, companies: companies || [], todos: todos || [] };
    },
    async company(id) {
      const [company, logs, activities, comments] = await Promise.all([
        one(client.from('v_company_overview').select('*').eq('id', id).limit(1)),
        one(client.from('company_logs').select('*').eq('company_id', id).order('log_date', { ascending: false })),
        one(client.from('activities').select('*').eq('company_id', id).order('act_date', { ascending: false })),
        one(client.from('v_comments_feed').select('*').eq('company_id', id).order('created_at', { ascending: false }))
      ]);
      return { company: (company && company[0]) || null, logs: logs || [], activities: activities || [], comments: comments || [] };
    },
    // 멘토의 유일한 쓰기
    async addComment(companyId, body, kind = '진행사항') {
      const { data, error } = await client.rpc('add_comment', { p_company_id: companyId, p_body: body, p_kind: kind });
      if (error) throw mapError(error);
      return data;
    },
    // 편집자 전용 저장 (낙관적 동시성)
    async saveCompany(id, patch, expectedVersion) {
      const { data, error } = await client.rpc('save_company', { p_id: id, p_patch: patch, p_expected_version: expectedVersion });
      if (error) throw mapError(error);
      return data;
    },
    async saveTodo(id, patch, expectedVersion) {
      const { data, error } = await client.rpc('save_todo', { p_id: id, p_patch: patch, p_expected_version: expectedVersion });
      if (error) throw mapError(error);
      return data;
    },
    async saveResource(id, patch, expectedVersion) {
      const { data, error } = await client.rpc('save_resource', { p_id: id, p_patch: patch, p_expected_version: expectedVersion });
      if (error) throw mapError(error);
      return data;
    }
  };
}
