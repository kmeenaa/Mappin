// A10 학생 동물 6종 (docs/screens.md A10, PRD 3-14). 동물 사이에 능력 차이는 없다.
export const STUDENT_ANIMALS = ["bear", "cat", "hedgehog", "penguin", "rabbit", "squirrel"] as const;
export type StudentAnimal = (typeof STUDENT_ANIMALS)[number];

export type StudentAnimalInfo = {
  label: string;
  modelUrl: string;
  // 이름 입력칸에 미리 들어 있는 예시 이름
  exampleName: string;
};

export const STUDENT_ANIMAL_INFO: Record<StudentAnimal, StudentAnimalInfo> = {
  bear: { label: "곰", modelUrl: "/models/student-bear.glb", exampleName: "별이" },
  cat: { label: "고양이", modelUrl: "/models/student-cat.glb", exampleName: "나비" },
  hedgehog: { label: "고슴도치", modelUrl: "/models/student-hedgehog.glb", exampleName: "가시" },
  penguin: { label: "펭귄", modelUrl: "/models/student-penguin.glb", exampleName: "뽀로" },
  rabbit: { label: "토끼", modelUrl: "/models/student-rabbit.glb", exampleName: "달이" },
  squirrel: { label: "다람쥐", modelUrl: "/models/student-squirrel.glb", exampleName: "토리" },
};

export function studentModelUrl(animal: StudentAnimal | undefined): string {
  return STUDENT_ANIMAL_INFO[animal ?? "bear"].modelUrl;
}
