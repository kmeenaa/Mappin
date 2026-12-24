// app/globals.css의 색 토큰과 같은 값 (docs/screens.md 3-8). three.js 재질은 CSS 변수를 읽지 못해 값을 복제해 둔다.
// 값을 바꿀 때는 globals.css도 함께 바꾼다.
export const theme = {
  woodDark: "#8f5a32",
  wood: "#b9793f",
  woodLight: "#e0aa72",
  paper: "#fff9ea",
  cream: "#f3dfb4",
  leafDark: "#3f7a3b",
  leaf: "#6fae5a",
  meadow: "#9ccf72",
  board: "#2f5a45",
  boardDeep: "#17483a",
  chalk: "#f4f7f2",
  sky: "#bfe6f2",
  sun: "#ffcf4a",
  coral: "#d9705c",
  blush: "#f59a8c",
} as const;
