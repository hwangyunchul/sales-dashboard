// session.js — 이메일 초대 + 비밀번호 로그인. 세션은 SDK 가 관리한다(브라우저 저장).
export function createSession(client) {
  return {
    async current() {
      const { data } = await client.auth.getSession();
      return (data && data.session) || null;
    },
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data.session;
    },
    async signOut() { await client.auth.signOut(); },
    // 초대 메일의 링크로 들어온 사용자가 비밀번호를 정하는 화면에서 호출
    async setPassword(password) {
      const { data, error } = await client.auth.updateUser({ password });
      if (error) throw error;
      return data.user;
    },
    onChange(cb) {
      const { data } = client.auth.onAuthStateChange((_event, session) => cb(session));
      return () => data.subscription.unsubscribe();
    }
  };
}
