import { STUDENT_ANIMALS, STUDENT_ANIMAL_INFO, type StudentAnimal } from "@/content/students";

// 떠난 친구의 편지 3통 (docs/screens.md B5, PRD 3-15). 아래 문장은 가안이며 검토가 필요하다.
// 편지에는 학생 이름만 끼워 넣는다. 아이의 이름 대신 "선생님"으로 부르고, 답장이나 남은 날은 말하지 않는다.
export type LetterNo = 1 | 2 | 3;

export const LETTER_TEXTS: Record<LetterNo, (studentName: string) => string> = {
  1: (student) =>
    [
      "선생님께,",
      "도시에서 소식을 들었어요. 마을 학교 앞 화단에 꽃이 피었대요!",
      `${student}에게도 안부를 전해 주세요. 선생님 덕분에 마을이 조금씩 깨어나는 것 같아요.`,
      "고마워요.",
    ].join("\n"),
  2: (student) =>
    [
      "선생님께,",
      "단원 숲에 열매가 열렸다는 이야기를 들었어요. 예전에 우리가 그 숲에서 뛰어놀던 날이 떠올라요.",
      `${student}와 함께 열심히 배우고 있다니 정말 든든해요. 언젠가 꼭 다시 가 보고 싶어요.`,
    ].join("\n"),
  3: (student) =>
    [
      "선생님께,",
      "숲이 가득 찼다고 들었어요. 마을이 예전처럼 되어 가고 있네요.",
      `${student}를 가르쳐 주신 덕분이에요. 정말 고마워요.`,
    ].join("\n"),
};

// 편지를 보낸 친구: 아이의 학생과 다른 동물 중에서 편지 순서대로 한 마리씩.
export function letterSender(no: LetterNo, ownAnimal: StudentAnimal): string {
  const others = STUDENT_ANIMALS.filter((a) => a !== ownAnimal);
  const animal = others[(no - 1) % others.length];
  return `${STUDENT_ANIMAL_INFO[animal].label} 친구`;
}
