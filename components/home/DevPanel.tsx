"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { copy } from "@/content/copy";
import {
  STUDENT_ANIMALS,
  STUDENT_ANIMAL_INFO,
  type StudentAnimal,
} from "@/content/students";
import { TEACHER_LOOKS, type TeacherLook } from "@/lib/teachers";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useTimeStore } from "@/stores/timeStore";

const SKIPS = [-7, -1, 1, 7];
const CHIP = "rounded-full border-2 px-3 py-1 text-sm";

// 테스트와 시연용 개발자 모드: 선생님 모습, 학생 동물, 날짜를 바로 바꾼다.
// 개발 서버(npm run dev)에서는 늘 보이고, 배포한 사이트에서는 NEXT_PUBLIC_ENABLE_DEV=true로 빌드했을 때만 보인다.
export function DevPanel({
  childId,
  teacher,
  animal,
}: {
  childId: string;
  teacher: TeacherLook;
  animal: StudentAnimal | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const devHour = useTimeStore((s) => s.devHour);
  const setDevHour = useTimeStore((s) => s.setDevHour);

  const enabled = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ENABLE_DEV === "true";
  if (!enabled) return null;

  async function apply(task: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    await task();
    window.location.reload();
  }

  return (
    <div className="absolute top-4 left-[150px] z-40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={copy.dev.button}
        title={copy.dev.button}
        className="flex size-10 items-center justify-center rounded-full border-2 border-dashed border-ink-soft bg-paper text-[22px] text-ink-soft shadow-[0px_4px_10px_0px_#4a332626] hover:brightness-95"
      >
        <Icon name="gear" />
      </button>
      {open ? (
        <section className="mt-2 flex w-[330px] flex-col gap-3 rounded-[20px] border-2 border-wood-light bg-paper p-4 shadow-[0px_10px_24px_0px_#4a332638]">
          <h2 className="font-display text-lg text-ink">{copy.dev.title}</h2>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-ink-soft">
              {copy.dev.time}: {devHour === null ? copy.dev.timeNow : copy.dev.timeValue(devHour)}
            </p>
            <input
              type="range"
              min={0}
              max={24}
              step={0.5}
              value={devHour ?? 12}
              aria-label={copy.dev.time}
              onChange={(e) => setDevHour(Number(e.target.value))}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDevHour(null)}
                aria-pressed={devHour === null}
                className={`${CHIP} ${devHour === null ? "border-wood-dark bg-leaf-dark text-paper" : "border-wood-light bg-paper text-ink"}`}
              >
                {copy.dev.timeNow}
              </button>
              <span className="text-xs text-ink-soft">{copy.dev.timeNote}</span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-ink-soft">{copy.dev.teacher}</p>
            <div className="flex flex-wrap gap-1.5">
              {TEACHER_LOOKS.map((look, i) => (
                <button
                  key={look}
                  type="button"
                  disabled={busy}
                  aria-pressed={teacher === look}
                  onClick={() =>
                    void apply(() =>
                      api.devSetCharacters(childId, { teacher: look }),
                    )
                  }
                  className={`${CHIP} ${teacher === look ? "border-wood-dark bg-leaf-dark text-paper" : "border-wood-light bg-paper text-ink"}`}
                >
                  {copy.childProfile.teacherOption(i + 1)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-ink-soft">{copy.dev.student}</p>
            <div className="flex flex-wrap gap-1.5">
              {STUDENT_ANIMALS.map((a) => (
                <button
                  key={a}
                  type="button"
                  disabled={busy}
                  aria-pressed={animal === a}
                  onClick={() =>
                    void apply(() =>
                      api.devSetCharacters(childId, { studentAnimal: a }),
                    )
                  }
                  className={`${CHIP} ${animal === a ? "border-wood-dark bg-leaf-dark text-paper" : "border-wood-light bg-paper text-ink"}`}
                >
                  {STUDENT_ANIMAL_INFO[a].label}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                aria-pressed={animal === null}
                onClick={() =>
                  void apply(() =>
                    api.devSetCharacters(childId, { studentAnimal: null }),
                  )
                }
                className={`${CHIP} ${animal === null ? "border-wood-dark bg-leaf-dark text-paper" : "border-wood-light bg-paper text-ink"}`}
              >
                {copy.dev.studentNone}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-ink-soft">
              {copy.dev.days}{" "}
              <span className="text-xs">({copy.dev.daysNote})</span>
            </p>
            <div className="flex gap-1.5">
              {SKIPS.map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={busy}
                  onClick={() => void apply(() => api.devSkipDays(d))}
                  className={`${CHIP} border-wood-light bg-paper text-ink`}
                >
                  {d > 0 ? `+${d}일` : `${d}일`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-ink-soft">
              {copy.dev.letter}{" "}
              <span className="text-xs">({copy.dev.letterNote})</span>
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void apply(() => api.devGrantLetter(childId))}
              className={`self-start ${CHIP} border-wood-light bg-paper text-ink`}
            >
              {copy.dev.letter}
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-ink-soft">
              {copy.dev.reset}{" "}
              <span className="text-xs">({copy.dev.resetNote})</span>
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (busy) return;
                setBusy(true);
                void api.devReset().then(() => {
                  window.history.replaceState(null, "", "/");
                  window.location.reload();
                });
              }}
              className="self-start rounded-full border-2 border-wood-dark bg-paper px-3 py-1 text-sm text-ink hover:brightness-95"
            >
              {copy.dev.reset}
            </button>
          </div>

          <div className="flex justify-end">
            <Button
              variant="soft"
              className="h-10 px-4 text-base"
              onClick={() => setOpen(false)}
            >
              {copy.dev.close}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
