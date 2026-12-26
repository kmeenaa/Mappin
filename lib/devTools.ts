// 테스트와 시연용 버튼(홈의 개발자 버튼, 가입의 인증 건너뛰기)을 보여 줄지.
// 개발 서버(npm run dev)에서는 늘 켜져 있고, 배포한 사이트에서는 NEXT_PUBLIC_ENABLE_DEV=true로 빌드했을 때만 켜진다.
export function devToolsEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ENABLE_DEV === "true";
}
