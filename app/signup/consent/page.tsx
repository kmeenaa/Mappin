"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { copy } from "@/content/copy";
import type { ConsentSelections } from "@/lib/api/client";
import { useSignupStore } from "@/stores/signupStore";
import { Button } from "@/components/ui/Button";
import { SkyBackground } from "@/components/ui/SkyBackground";
import { FormCard } from "@/components/ui/FormCard";
import { StepIndicator } from "@/components/ui/StepIndicator";
import { BackPill } from "@/components/ui/BackPill";
import { Toggle } from "@/components/ui/Toggle";

type ToggleKey = keyof ConsentSelections;
const TOGGLE_KEYS: ToggleKey[] = [
  "terms",
  "childData",
  "voice",
  "research",
  "friendsVisibility",
];
const REQUIRED_KEYS: ToggleKey[] = ["terms", "childData"];
// Figma 순서: AI 처리 위탁은 검토 중이라 켜진 채 잠겨 있다.
const ROWS = [
  "terms",
  "childData",
  "aiTransfer",
  "voice",
  "research",
  "friendsVisibility",
] as const;

// A3. 동의 (docs/screens.md A3). 처음에는 모두 꺼져 있다.
export default function ConsentPage() {
  const router = useRouter();
  const setConsents = useSignupStore((state) => state.setConsents);

  const [values, setValues] = useState<ConsentSelections>({
    terms: false,
    childData: false,
    voice: false,
    research: false,
    friendsVisibility: false,
  });
  const [submitted, setSubmitted] = useState(false);
  const [expanded, setExpanded] = useState<(typeof ROWS)[number] | null>(null);

  const allOn = TOGGLE_KEYS.every((key) => values[key]);
  const requiredOk = REQUIRED_KEYS.every((key) => values[key]);

  function toggleAll() {
    const next = !allOn;
    setValues(
      Object.fromEntries(
        TOGGLE_KEYS.map((key) => [key, next]),
      ) as ConsentSelections,
    );
  }

  function toggleOne(key: ToggleKey) {
    setValues((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleNext() {
    setSubmitted(true);
    if (!requiredOk) return;
    setConsents(values);
    router.push("/signup/verify");
  }

  return (
    <SkyBackground variant="flowers">
      <BackPill
        label={copy.nav.backPrev}
        onClick={() => router.push("/signup")}
      />

      <main className="z-10 flex flex-1 flex-col items-center justify-center px-4 py-8">
        <FormCard className="max-w-[600px] gap-3">
          <StepIndicator steps={copy.signup.stepNumbers} current={1} />

          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-[28px] leading-none text-ink">
              {copy.consent.title}
            </h1>
            <span className="rounded-full bg-sun px-2.5 py-0.5 text-[12px] text-ink">
              {copy.consent.draftChip}
            </span>
          </div>

          <div className="flex items-center gap-2.5 rounded-[14px] bg-cream p-3">
            <Toggle
              checked={allOn}
              onChange={toggleAll}
              label={copy.consent.agreeAll}
            />
            <span className="flex-1 text-[15px] text-ink">
              {copy.consent.agreeAll}
            </span>
          </div>

          <ul className="flex flex-col gap-3">
            {ROWS.map((row) => {
              const required = row !== "aiTransfer" && REQUIRED_KEYS.includes(row);
              return (
                <li
                  key={row}
                  className="flex flex-col gap-2 rounded-[14px] p-1"
                >
                  <div className="flex items-center gap-2.5">
                    {row === "aiTransfer" ? (
                      <Toggle
                        checked
                        disabled
                        label={copy.consent.items[row].title}
                      />
                    ) : (
                      <Toggle
                        checked={values[row]}
                        onChange={() => toggleOne(row)}
                        label={copy.consent.items[row].title}
                      />
                    )}
                    <span className="flex-1 text-[15px] text-ink">
                      {copy.consent.items[row].title}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] text-ink ${
                        row === "aiTransfer"
                          ? "bg-sky"
                          : required
                            ? "bg-meadow"
                            : "bg-cream"
                      }`}
                    >
                      {row === "aiTransfer"
                        ? copy.consent.pending
                        : required
                          ? copy.consent.required
                          : copy.consent.optional}
                    </span>
                    <button
                      type="button"
                      className="text-[12px] whitespace-nowrap text-ink-soft"
                      onClick={() =>
                        setExpanded((prev) => (prev === row ? null : row))
                      }
                    >
                      {expanded === row
                        ? copy.consent.collapse
                        : copy.consent.expand}
                    </button>
                  </div>
                  {expanded === row ? (
                    <div className="ml-16 flex flex-col gap-2 rounded-xl bg-cream p-3 text-[14px] text-ink-soft">
                      <dl className="flex flex-col gap-1.5">
                        {copy.consent.items[row].details.map((d) => (
                          <div key={d.label}>
                            <dt className="text-[13px] text-ink">{d.label}</dt>
                            <dd>{d.text}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="border-t border-wood-light/40 pt-2">
                        <span className="text-ink">{copy.consent.declineLabel}</span>{" "}
                        {copy.consent.items[row].onDecline}
                      </p>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>

          {submitted && !requiredOk ? (
            <p className="text-[13px] text-coral-dark">
              {copy.consent.requiredReason}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button onClick={handleNext}>{copy.consent.next}</Button>
          </div>
        </FormCard>
      </main>
    </SkyBackground>
  );
}
