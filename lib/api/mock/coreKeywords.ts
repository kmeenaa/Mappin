import type { Board, BoardCoverage } from "@/lib/types";

// 임시 서버(mock)에서만 쓰는 수업별 핵심 단어. 실제 서버가 계산해서 `coverage`만 보내 주는 값을 흉내 낸다.
// 화면 코드(app, components, stores)는 이 파일을 읽지 않는다. (CLAUDE.md: 필요한 내용은 브라우저로 보내지 않는다)
// 한 줄: 핵심 단어 [탭] 다른 표현(쉼표로 구분)
const TABLE: Record<string, string> = {
  // C2 뼈와 근육
  "lesson-2-1": `뼈	뼈대, 뼈다귀
근육	힘살, 알통
기관	몸속 기관, 장기
보호	지켜주다, 감싸다, 보호하다, 지켜 줌, 감싸 줌
아래팔뼈	팔 아래쪽 뼈, 팔꿈치 아래에 있는 뼈, 팔뚝뼈
머리뼈	해골
갈비뼈	갈빗대
척추뼈	척추, 등뼈
목뼈	목의 뼈, 목에 있는 뼈
팔뼈	팔의 뼈, 팔에 있는 뼈
다리뼈	다리의 뼈, 다리에 있는 뼈
뇌	머리
팔 안쪽 근육	안쪽 근육
팔 바깥쪽 근육	바깥쪽 근육
심장	하트, 염통, 가슴에서 뛰는 곳
폐	허파`,
  // C3 소화
  "lesson-2-2": `소화	음식을 잘게 쪼개는 것, 잘게 쪼개기, 녹이기, 부수기
영양소	영양분, 양분, 영양
수분	물, 물기
식도	음식물이 내려가는 길, 밥 내려가는 관
위	위장, 밥통
작은창자	소장, 꼬불꼬불한 창자
큰창자	대장
항문	똥구멍
간	배 오른쪽 위에 있는 기관
쓸개	쓸개주머니, 간 밑의 주머니
이자	췌장
입	입안
찌꺼기	똥, 응가, 남은 거
소화기관	소화하는 기관, 음식 지나가는 길`,
  // C4 순환
  "lesson-2-3": `혈액	피
혈액 순환	피가 도는 것, 피가 온몸을 도는 것, 순환, 피가 돈다, 빙글빙글 돈다
순환기관	피를 돌게 하는 곳, 피 돌리는 기관
심장	하트, 염통, 가슴에서 뛰는 곳
혈관	핏줄, 피 길
펌프 작용	펌프질, 피를 밀어내는 것, 펌프작용, 펌프, 쿵쿵 밀기
영양소	영양분, 양분, 영양
산소	몸에 필요한 기체, 오투
온몸	몸 전체, 몸 곳곳, 발끝까지`,
  // C5 호흡
  "lesson-2-4": `호흡	숨, 숨쉬기, 숨 쉬는 것, 숨 쉬는 거
호흡기관	숨 쉬는 곳, 숨 쉬는 기관
코	콧구멍
숨관	숨이 지나가는 곳, 숨길
숨관가지	기관지
폐	허파
공기	바람
산소	몸에 필요한 기체, 오투
이산화 탄소	이산화탄소
몸속	몸 안`,
  // C6 배설
  "lesson-2-5": `배설	필요 없는 것을 내보내는 것, 오줌 누기, 쉬하기
배설기관	오줌을 만들고 내보내는 곳, 오줌 만드는 기관
노폐물	몸에 필요 없는 것, 필요 없는 것, 몸 쓰레기
콩팥	신장
오줌	소변, 쉬
오줌관	오줌이 지나가는 길, 요관
방광	오줌보, 오줌이 모이는 곳, 오줌주머니
혈액	피
혈관	핏줄, 피 길
영양소	영양분, 양분, 영양
온몸	몸 전체, 몸 곳곳, 발끝까지`,
  // C7 운동할 때의 변화
  "lesson-2-6": `산소	몸에 필요한 기체, 오투
영양소	영양분, 양분, 영양
노폐물	몸에 필요 없는 것, 필요 없는 것, 몸 쓰레기
호흡	숨쉬기, 숨 쉬는 것, 숨, 숨 쉬는 거
심장	하트, 염통, 가슴에서 뛰는 곳
맥박	맥, 손목에서 콩콩
체온	몸의 온도, 열, 몸이 뜨거워, 몸이 더워
뼈	뼈대, 뼈다귀
근육	알통
소화기관	음식을 소화하는 곳, 소화하는 기관, 음식 지나가는 길
호흡기관	숨 쉬는 곳, 숨 쉬는 기관
순환기관	피를 돌게 하는 곳, 피 돌리는 기관
배설기관	오줌을 만들고 내보내는 곳, 오줌 만드는 기관
운동	달리기, 뛰기, 줄넘기, 체육
이산화 탄소	이산화탄소
배설	오줌 누기, 쉬하기`,
  // C8 질병과 생활 습관
  "lesson-2-7": `질병	병, 아픈 것, 아픈 거
예방	미리 막는 것, 안 걸리게 하는 것
감기	코감기, 목감기, 고뿔
비염	코가 막히는 병
장염	배탈
변비	똥이 안 나오는 병, 똥이 안 나와
충치	썩은 이, 이가 썩은 것, 이가 썩어
소화기관	음식을 소화하는 곳, 소화하는 기관, 음식 지나가는 길
호흡기관	숨 쉬는 곳, 숨 쉬는 기관
건강한 생활 방식	좋은 습관, 건강 습관
운동	달리기, 뛰기, 줄넘기, 체육
손 씻기	손 닦기
양치	양치질, 이 닦기
골고루 먹기	편식 안 하기, 채소`,
};

type Keyword = { term: string; variants: Set<string> };

// 띄어쓰기와 문장부호를 지우고 비교한다
function squash(text: string): string {
  return text.replace(/[\s.,!?~'"“”‘’()\[\]·]/g, "");
}

// 낱말 끝에 붙은 조사를 한 번 뗀 모양. "뼈는" → "뼈"
const JOSA = ["으로", "에서", "에게", "은", "는", "이", "가", "을", "를", "의", "도", "에", "와", "과", "로", "만"];
function withoutJosa(word: string): string[] {
  const forms = [word];
  for (const josa of JOSA) {
    if (word.length > josa.length && word.endsWith(josa)) forms.push(word.slice(0, -josa.length));
  }
  return forms;
}

const parsed = new Map<string, Keyword[]>();

function keywordsFor(lessonId: string): Keyword[] {
  const cached = parsed.get(lessonId);
  if (cached) return cached;
  const keywords = (TABLE[lessonId] ?? "")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [term, aliases = ""] = line.split("\t");
      const variants = new Set([squash(term), ...aliases.split(",").map((a) => squash(a)).filter(Boolean)]);
      return { term, variants };
    });
  parsed.set(lessonId, keywords);
  return keywords;
}

/**
 * 수업 준비 바 계산(mock). 서버와 같은 규칙: 낱말 단위로 세고 띄어쓰기와 조사는 무시한다.
 * 칠판에 놓지 않은 카드(`placed: false`)도 센다. needed = 90% 내림, 통과 = filled >= needed.
 * 이 수업에 핵심 단어가 없으면 막지 않는다(passed).
 */
export function computeKeywordCoverage(lessonId: string, board: Board): BoardCoverage {
  const keywords = keywordsFor(lessonId);
  const total = keywords.length;
  const needed = Math.floor(total * 0.9);

  // 아이가 쓴 말들. 카드 글자, 상자 이름, 선 위의 말이 낱말 하나로 맞아야 센다.
  const sources: { id: string; text: string }[] = [
    ...board.cards.map((c) => ({ id: c.id, text: c.text })),
    ...board.boxes.map((b) => ({ id: b.id, text: b.name })),
    ...board.lines.flatMap((l) => (l.label ? [{ id: l.id, text: l.label }] : [])),
  ];

  const countedIds: string[] = [];
  let filled = 0;
  for (const keyword of keywords) {
    const hit = sources.find((s) => {
      const forms = withoutJosa(squash(s.text));
      return forms.some((form) => keyword.variants.has(form));
    });
    if (hit) {
      filled += 1;
      if (!countedIds.includes(hit.id)) countedIds.push(hit.id);
    }
  }
  const left = Math.max(0, needed - filled);
  return { filled, total, needed, left, passed: filled >= needed, countedIds };
}
