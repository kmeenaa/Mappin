// 차시 제목("2차시. 소화")에서 번호와 이름을 나눈다. 형식이 다르면 이름만 돌려준다.
export function splitLessonTitle(title: string): { order: string; name: string } {
  const match = /^(\d+)차시\.\s*(.+)$/.exec(title);
  return match ? { order: match[1], name: match[2] } : { order: "", name: title };
}
