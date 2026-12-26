// 교장선생님의 말. 검토한 문장만 넣는다. LLM으로 만들지 않는다 (CLAUDE.md, docs/screens.md 3-9).
// 끼워 넣는 단어는 아이가 쓴 카드 이름뿐이다. 판서 도움말은 PRD 3-2의 3단계 표를 그대로 옮긴다.

type HelpTemplate = (card1: string, card2: string) => string;
type HelpLevels = [HelpTemplate, HelpTemplate, HelpTemplate];

export const boardHelp: Record<"notStarted" | "allInOneBox" | "loneCard" | "groupedNoLinks", HelpLevels> & {
  onTrack: string;
} = {
  notStarted: [
    () => "제일 중요한 카드를 가운데 놓아 볼까요?",
    (card1) => `"${card1}"부터 놓아 볼까요?`,
    (card1, card2) => `"${card1}"과 "${card2}"를 가까이 둘까요, 멀리 둘까요?`,
  ],
  allInOneBox: [
    () => "이 안에서 또 나눌 수 있을까요?",
    (card1) => `"${card1}"와 같은 편은 누구일까요?`,
    (card1, card2) => `"${card1}"과 "${card2}"는 같은 편일까요?`,
  ],
  loneCard: [
    () => "혼자 있는 카드가 있네요. 어디랑 친할까요?",
    (card1) => `"${card1}"는 어디랑 친할까요?`,
    (card1, card2) => `"${card1}"과 "${card2}"는 어떤 사이일까요?`,
  ],
  groupedNoLinks: [
    () => "두 카드는 어떤 사이일까요? 선으로 이어 볼까요?",
    (card1) => `"${card1}"는 어떤 카드와 이어질까요?`,
    (card1, card2) => `"${card1}"과 "${card2}"는 어떤 사이일까요?`,
  ],
  onTrack: "잘하고 있어요. 계속 이어볼까요?",
};

// 화단 물 주기(B2)에서 교장선생님이 하는 말 (docs/screens.md B2). 재촉하지 않고, 며칠째인지 말하지 않는다.
export const gardenLines = {
  ask: "오늘도 출근하셨네요! 출근 체크로 화단에 물을 줄까요?",
  bloom: "출근 체크 끝! 꽃이 피었어요!",
} as const;

// 학생 고르기(A10)에서 교장선생님이 하는 말 (docs/screens.md A10).
export const studentNewLines = {
  intro: "마을에 남은 학생이에요. 오늘부터 선생님이 이 친구의 담임 선생님이에요! 함께할 친구를 눌러서 골라 주세요.",
  picked: "좋은 선택이에요! 이름을 정하고 '이 친구로 할래요'를 눌러 주세요.",
  enter: "같이 학교에 들어가 볼까요?",
} as const;

// 튜토리얼에서 교장선생님이 하는 말 (docs/screens.md A9). 장면 순서대로 한 장면에 한 말이다.
export const tutorialLines = [
  "어서 와요, 선생님! 나는 이 학교 등불을 지키는 교장선생님이에요. 곧 이 학생이 선생님 수업을 들으러 올 거예요.",
  "수업을 마치면 숲에 새싹이 돋아요. 쪽지시험을 마칠 때마다 나무가 자라요. 이번엔 내가 먼저 해 볼게요!",
  "교과서를 보며 오늘 배울 중요한 낱말을 써 보세요. 쓸수록 바가 올라가요. 등불 선을 넘으면 수업 준비 끝!",
  "중요한 낱말이 충분히 모였어요! 다른 낱말도 더 써도 좋아요. 이제 칠판에 낱말 카드를 놓고 이어 볼까요? 이걸 판서라고 해요.",
  "두 카드를 차례로 누르면 화살표가 생겨요. 선 위에는 두 카드가 어떤 사이인지 써요.",
  "혼자 있는 카드가 보이네요! 어디랑 친할까요? 막히면 나를 눌러요. 누를수록 조금씩 더 도와줄게요.",
  "같은 무리는 동그라미로 묶어 상자를 만들어요. 카드를 누르면 왜 그런지 한 줄 메모도 붙일 수 있어요.",
  "판서와 설명에 없는 것은 학생도 몰라요. 중요한 것은 빠짐없이 넣어 주세요!",
  "설탕과 소금은 물에 녹는 물질이라서 용질이에요. 설탕이 물에 녹아 골고루 섞이면 용액이 돼요. 그리고 물은 용매예요.",
  "가르치는 방식에는 정답이 없어요. 내 판서와 설명은 예시일 뿐이에요. 선생님만의 말로 설명해 주세요!",
] as const;

// 오프닝(A0): 가입 전에 보여 주는 마을 이야기. 말한 사람이 "교장선생님"인지 "학생"인지 함께 적는다.
export const openingLetter = {
  to: "새로 오실 선생님께",
  body: [
    "우리 마을 학교에는 선생님이 필요해요.",
    "궁금한 게 아주 많은 학생이 기다리고 있어요.",
    "",
    "꼭 어른이 아니어도 괜찮아요.",
    "배운 것을 나눠 줄 수 있다면",
    "누구나 선생님이 될 수 있어요.",
    "",
    "등불을 켜고 기다릴게요.",
  ],
  from: "교장선생님 드림",
} as const;

export type OpeningLine = { speaker: "narration" | "guide" | "student"; text: string };

// 장면 2~6. 한 장면에 말이 여러 개면 "다음"으로 차례로 넘긴다.
export const openingScenes: Record<2 | 3 | 4 | 5 | 6, readonly OpeningLine[]> = {
  2: [
    {
      speaker: "narration",
      text: "숲속 작은 마을에 학교가 하나 있었어요. 학생들이 배울 때마다 나무가 한 뼘씩 자라는 신기한 마을이에요.",
    },
    {
      speaker: "narration",
      text: "그런데 도시에 큰 학교가 생기자, 선생님도 학생들도 하나둘 마을을 떠났어요.",
    },
  ],
  3: [
    { speaker: "guide", text: "정말 와 주셨군요! 기다리고 있었어요. 이 마을에서는 배운 것이 나무로 자라요." },
    { speaker: "guide", text: "그런데 가르쳐 줄 선생님이 떠난 뒤로는 새 나무, 새 꽃이 자라지 않았어요. 여기 화단도 이렇게 비게 되었어요." },
  ],
  4: [
    { speaker: "guide", text: "마을에 남은 학생이에요. 오늘부터 선생님이 이 친구의 담임 선생님이에요!" },
    { speaker: "guide", text: "아직 이 친구는 모르는 게 많답니다." },
  ],
  5: [{ speaker: "student", text: "선생님, 큰일 났어요! 설탕을 물에 넣었는데 없어졌어요. 누가 훔쳐 갔나 봐요!" }],
  6: [
    { speaker: "guide", text: "선생님이 가르친 것은 나무에 그대로 담겨요." },
    { speaker: "guide", text: "나무와 꽃들이 하나둘 늘어나면, 떠났던 친구들도 돌아올지 몰라요." },
  ],
};
