"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import { studentNewLines } from "@/content/guide";
import { STUDENT_ANIMALS, STUDENT_ANIMAL_INFO, type StudentAnimal } from "@/content/students";
import { isAllowedStudentName } from "@/lib/rules/signupValidation";
import { useStudentStore } from "@/stores/studentStore";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { Button } from "@/components/ui/Button";
import { useTypedLength } from "@/components/session/DialogueBubble";
import { CAST_SLOTS, StudentCast } from "@/components/world/StudentCast";
import { TutorialOwl } from "@/components/world/TutorialOwl";
import type { WorldStatus } from "@/components/world/WorldCanvas";

const CHIP_BASE = "absolute -translate-x-1/2 rounded-full border-2 px-4 py-2 text-lg font-display transition";

// A10. 학생 고르기 (docs/screens.md A10). 한 번 고르면 동물은 바꿀 수 없고, 건너뛰기도 없다.
export default function StudentNewPage() {
  const router = useRouter();
  const [childId, setChildId] = useState<string | null>(null);
  const [animal, setAnimal] = useState<StudentAnimal | null>(null);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [entering, setEntering] = useState(false);
  const [world, setWorld] = useState<WorldStatus>("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await api.getCurrentChildId();
      if (!id) {
        router.replace("/profiles");
        return;
      }
      const child = (await api.getChildren()).find((c) => c.id === id);
      if (cancelled) return;
      if (!child) {
        router.replace("/profiles");
        return;
      }
      // 이미 고른 아이는 다시 고르지 못한다.
      if (child.student) {
        router.replace("/home");
        return;
      }
      setChildId(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const line = entering ? studentNewLines.enter : animal ? studentNewLines.picked : studentNewLines.intro;
  // 문장이 끝나면 다음 문장은 새 줄에서 시작한다.
  const text = line.replace(/([.!?])\s+/g, "$1\n");
  const typed = useTypedLength(line, text);
  const shown = Array.from(text).slice(0, typed).join("");

  function pick(next: StudentAnimal) {
    setAnimal(next);
    setName(STUDENT_ANIMAL_INFO[next].exampleName);
    setProblem(null);
  }

  async function handleConfirm() {
    if (!childId || !animal || saving) return;
    if (name.trim().length === 0) {
      setProblem(copy.studentNew.nameEmpty);
      return;
    }
    if (!isAllowedStudentName(name)) {
      setProblem(copy.studentNew.nameRejected);
      return;
    }
    setSaving(true);
    try {
      await api.createStudent(childId, animal, name.trim());
      useStudentStore.getState().set(animal);
    } catch {
      setProblem(copy.studentNew.saveFailed);
      setSaving(false);
      return;
    }
    setEntering(true);
    // 튜토리얼 끝에서 첫 수업으로 가려던 아이는 숲으로, 아니면 홈으로 간다.
    const next = new URLSearchParams(window.location.search).get("next") === "forest" ? "/forest" : "/home";
    window.setTimeout(() => router.push(next), 2200);
  }

  if (!childId) return null;

  return (
    <Stage className="bg-meadow">
      <StageBackdrop variant="flowers" />
      {/* 3D를 켜지 못하면 같은 일을 하는 버튼만 남는다 */}
      <div className="absolute inset-0">
        <StudentCast chosen={animal} onStatus={setWorld} />
      </div>

      {STUDENT_ANIMALS.map((a, i) => (
        <button
          key={a}
          type="button"
          aria-pressed={animal === a}
          disabled={entering}
          onClick={() => pick(a)}
          className={`${CHIP_BASE} ${
            animal === a ? "border-wood-dark bg-leaf-dark text-paper" : "border-wood-light bg-paper text-ink hover:brightness-95"
          }`}
          style={{ left: CAST_SLOTS[i].x, top: world === "failed" ? 300 : 470 }}
        >
          {STUDENT_ANIMAL_INFO[a].label}
        </button>
      ))}

      {animal ? (
        <div className="absolute top-[540px] left-1/2 flex -translate-x-1/2 items-center gap-3">
          <label htmlFor="student-name" className="text-lg font-display text-ink">
            {copy.studentNew.nameLabel}
          </label>
          <input
            id="student-name"
            value={name}
            maxLength={8}
            disabled={entering}
            onChange={(e) => {
              setName(e.target.value);
              setProblem(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleConfirm();
            }}
            className="h-14 w-44 rounded-[14px] border-2 border-wood-light bg-paper px-4 text-lg text-ink"
          />
          <Button disabled={saving || entering} onClick={() => void handleConfirm()}>
            {saving ? copy.studentNew.saving : copy.studentNew.confirm}
          </Button>
        </div>
      ) : null}
      {problem ? (
        <p role="alert" className="absolute top-[606px] left-1/2 -translate-x-1/2 rounded-full bg-paper px-4 py-1 text-base text-ink">
          {problem}
        </p>
      ) : null}

      {/* 왼쪽 아래: 교장선생님과 대화창 */}
      <div className="pointer-events-none absolute bottom-6 left-6 z-30 flex items-end gap-3">
        <TutorialOwl size={110} fallback={null} />
      </div>
      <div className="absolute bottom-6 left-[150px] z-30 w-[560px] rounded-[20px] border-2 border-wood-light bg-paper px-5 py-4 shadow-[0_4px_10px_rgba(74,51,38,0.15)]">
        <span className="absolute -top-6 left-4 rounded-full bg-wood-dark px-5 py-1 text-[26px] leading-none font-display text-paper">
          {copy.tutorial.owlTag}
        </span>
        <p className="min-h-[78px] text-lg leading-snug whitespace-pre-line text-ink" aria-live="polite">
          {shown}
        </p>
      </div>

      {/* 학교 문이 열리는 연출 */}
      {entering ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex overflow-hidden" aria-hidden>
          <div className="student-door-left h-full w-1/2 border-r-4 border-wood-dark bg-wood-light" />
          <div className="student-door-right h-full w-1/2 border-l-4 border-wood-dark bg-wood-light" />
        </div>
      ) : null}
    </Stage>
  );
}
