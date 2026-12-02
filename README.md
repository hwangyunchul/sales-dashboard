# 황윤철 팀장 영업 대시보드 (웹/PWA)

기존 앱 화면(CSS·UI 코드)을 그대로 이식한 단일 페이지입니다.
데이터는 Supabase 에서 로그인한 사용자의 권한으로 읽습니다.

- 로그인: Supabase Auth (이메일/비밀번호). 최초 사용자는 초대 메일 링크로 비밀번호 설정.
- 역할: editor(황윤철) = 입력·수정, mentor(박윤식) = 열람 + 코멘트만.
- 이 저장소에는 고객 데이터가 없습니다. 데이터는 전부 Supabase 테이블에 있습니다.
- 운영/배포 기록: docs/DEPLOY.md (워크스페이스)

구성
- index.html : 화면 + 데이터 어댑터(단일 파일)
- manifest.webmanifest / sw.js / icons : 설치형(PWA) 자산. start_url·scope = /sales-dashboard/
- .nojekyll  : GitHub Pages Jekyll 비활성화

## 설치형(PWA)
- manifest: `display: standalone`, scope/start_url `/sales-dashboard/`, 192·512 아이콘 + maskable, apple-touch-icon 180.
- 서비스 워커: `/sales-dashboard/` 범위에서 **정적 자산(아이콘·매니페스트)만** 네트워크 우선으로 캐시합니다.
  HTML·업무 데이터·인증 토큰·Supabase API 응답은 캐시하지 않습니다(교차 오리진·Authorization 요청은 즉시 통과).
- 지원 브라우저: 우하단 "앱 설치" 버튼(beforeinstallprompt). iPhone Safari: "홈 화면에 추가" 안내 카드.
- 푸시 알림·오프라인 편집은 지원하지 않습니다.
