"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { ConsentKey, ConsentStatus } from "@/lib/api/client";
import { copy } from "@/content/copy";
import { Icon } from "@/components/ui/Icon";
import type { Child, WeekPlan } from "@/lib/types";
import { Stage } from "@/components/ui/Stage";
import { StageBackdrop } from "@/components/ui/StageBackdrop";
import { BackPill } from "@/components/ui/BackPill";
import { TitlePill } from "@/components/ui/TitlePill";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Toggle } from "@/components/ui/Toggle";

// E1. 보호자 화면 (docs/screens.md E1, Figma 33:1290). 점수, 틀린 개수, 아이가 말한 문장은 보여주지 않는다.
// 친구 허락과 기기 연결 코드/PIN은 친구 화면(구현 순서 8)과 아이 로그인을 만들 때 함께 붙인다.
const OPTIONAL_CONSENTS: ConsentKey[] = ["voice", "research", "friendsVisibility"];
const LOCKED_CONSENTS: ConsentKey[] = ["terms", "childData"];
const CARD = "flex flex-col gap-2.5 rounded-[28px] border-2 border-wood-light bg-paper p-7 shadow-[0px_14px_28px_0px_#4a332642]";

type PendingRest = { childId: string; childNickname: string; date: string };

const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

function restDateLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${month}월 ${day}일 ${WEEKDAYS[new Date(year, month - 1, day).getDay()]}`;
}

function agreedLabel(date: string): string {
  const [, month, day] = date.slice(0, 10).split("-").map(Number);
  return copy.parent.consents.agreedAt(`${month}월 ${day}일`);
}

export default function ParentPage() {
  const router = useRouter();
  const [children, setChildren] = useState<Child[] | null>(null);
  const [consents, setConsents] = useState<ConsentStatus | null>(null);
  const [pendingRests, setPendingRests] = useState<PendingRest[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [showRequired, setShowRequired] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [connectCodes, setConnectCodes] = useState<Record<string, string>>({});

  async function fetchAll() {
    const mine = await api.getMyChildren();
    const consentStatus = await api.getConsents();
    const plans = await Promise.all(mine.map((c) => api.getWeekPlan(c.id)));
    const rests: PendingRest[] = [];
    plans.forEach((plan: WeekPlan | null, i) => {
      if (!plan) return;
      plan.items.forEach((item) => {
        if (item.kind === "rest" && item.approval === "pending") {
          rests.push({ childId: mine[i].id, childNickname: mine[i].nickname, date: item.date });
        }
      });
    });
    return { children: mine, consents: consentStatus, pendingRests: rests };
  }

  async function loadAll() {
    const result = await fetchAll();
    setChildren(result.children);
    setConsents(result.consents);
    setPendingRests(result.pendingRests);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await fetchAll();
      if (cancelled) return;
      setChildren(result.children);
      setConsents(result.consents);
      setPendingRests(result.pendingRests);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSaveNickname(childId: string) {
    await api.updateNickname(childId, nicknameDraft.trim());
    setEditingId(null);
    await loadAll();
  }

  async function handleToggleConsent(key: ConsentKey, agreed: boolean) {
    setConsents(await api.setConsent(key, agreed));
  }

  async function handleDeleteData(childId: string) {
    if (!window.confirm(copy.parent.deleteData.confirm1)) return;
    if (!window.confirm(copy.parent.deleteData.confirm2)) return;
    await api.deleteChildData(childId);
    setNotice(copy.parent.deleteData.done);
  }

  async function handleLogout() {
    await api.logout();
    router.push("/");
  }

  async function handleWithdraw() {
    if (!window.confirm(copy.parent.account.withdrawConfirm1)) return;
    if (!window.confirm(copy.parent.account.withdrawConfirm2)) return;
    await api.deleteAccount();
    router.push("/");
  }

  async function handleRest(childId: string, date: string, approve: boolean) {
    await api.setRestApproval(childId, date, approve ? "approved" : null);
    await loadAll();
  }

  if (!children || !consents) return null;

  return (
    <Stage>
      <StageBackdrop variant="flowers" />
      <BackPill label={copy.parent.back} onClick={() => router.push("/profiles")} />
      <TitlePill>{copy.parent.title}</TitlePill>
      {/* 아이 계정으로: 프로필을 고르고 그 아이의 비밀번호를 넣으면 들어간다(A7-1) */}
      <Button variant="secondary" className="absolute top-[18px] right-6 z-20" onClick={() => router.push("/profiles")}>
        <Icon name="smile" className="mr-2" />
        {copy.parent.toChild}
      </Button>

      {notice ? (
        <p role="status" className="absolute top-[28px] right-[200px] z-20 rounded-full bg-sun px-4 py-1 text-sm text-ink">
          {notice}
        </p>
      ) : null}

      <div className="absolute top-[84px] left-10 flex w-[456px] flex-col gap-4">
        <section className={CARD}>
          <h2 className="font-display text-[22px] text-ink">{copy.parent.pending(pendingRests.length)}</h2>
          {pendingRests.length === 0 ? <p className="text-sm text-ink-soft">{copy.parent.pendingEmpty}</p> : null}
          {pendingRests.map((rest) => (
            <div key={`${rest.childId}-${rest.date}`} className="flex flex-col gap-2 rounded-[18px] bg-cream p-3.5">
              <p className="text-[15px] text-ink">
                <Icon name="moon" className="mr-1.5" />
                {copy.parent.restApprovals.line(rest.childNickname, restDateLabel(rest.date))}
              </p>
              <p className="text-[13px] text-ink-soft">{copy.parent.restApprovals.hint}</p>
              <div className="flex justify-end gap-2">
                <Button variant="soft" onClick={() => handleRest(rest.childId, rest.date, false)}>
                  {copy.parent.restApprovals.reject}
                </Button>
                <Button onClick={() => handleRest(rest.childId, rest.date, true)}>{copy.parent.restApprovals.approve}</Button>
              </div>
            </div>
          ))}
        </section>

        <section className={CARD}>
          <h2 className="font-display text-[22px] text-ink">{copy.parent.deleteData.title}</h2>
          {children.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => handleDeleteData(child.id)}
              className="min-h-11 w-fit text-left text-[15px] text-coral-dark"
            >
              <Icon name="trash" className="mr-1.5" />
              {copy.parent.deleteData.button(child.nickname)}
            </button>
          ))}
          <p className="text-xs text-ink-soft">{copy.parent.deleteData.hint}</p>
          <div className="flex gap-5 text-sm">
            <button type="button" onClick={handleLogout} className="min-h-11 text-ink">
              {copy.parent.account.logout}
            </button>
            <button type="button" onClick={handleWithdraw} className="min-h-11 text-ink-soft">
              {copy.parent.account.withdraw}
            </button>
          </div>
        </section>
      </div>

      <div className="absolute top-[84px] left-[528px] flex w-[456px] flex-col gap-4">
        <section className={CARD}>
          {children.map((child) => (
            <div key={child.id} className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <Image src="/images/student-face.svg" alt="" width={60} height={60} />
                <p className="min-w-0 flex-1 font-display text-xl text-ink">{copy.parent.children.childLine(child.nickname, child.grade)}</p>
                {editingId === child.id ? null : (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditingId(child.id);
                      setNicknameDraft(child.nickname);
                    }}
                  >
                    <Icon name="pencil" className="mr-2" />
                    {copy.parent.children.edit}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="soft"
                  className="!h-10 !px-4 !text-[15px]"
                  onClick={async () => {
                    const { code } = await api.createConnectCode(child.id);
                    setConnectCodes((prev) => ({ ...prev, [child.id]: code }));
                  }}
                >
                  {copy.parent.children.connectCode}
                </Button>
                <Button
                  variant="soft"
                  className="!h-10 !px-4 !text-[15px]"
                  onClick={() => router.push(`/profiles/${child.id}/pin/new?from=parent`)}
                >
                  {copy.parent.children.resetPin}
                </Button>
              </div>
              {connectCodes[child.id] ? (
                <p role="status" className="rounded-[14px] bg-cream px-3 py-2 text-sm text-ink">
                  <span className="font-display text-xl tracking-widest">{copy.parent.children.connectCodeLine(connectCodes[child.id])}</span>
                  <span className="block text-xs text-ink-soft">{copy.parent.children.connectCodeHelp}</span>
                </p>
              ) : null}
              {editingId === child.id ? (
                <div className="flex items-end gap-2">
                  <Input label={copy.parent.children.nicknameLabel} value={nicknameDraft} maxLength={8} onChange={(e) => setNicknameDraft(e.target.value)} />
                  <Button onClick={() => handleSaveNickname(child.id)}>{copy.parent.children.nicknameSave}</Button>
                  <Button variant="soft" onClick={() => setEditingId(null)}>
                    {copy.parent.children.cancel}
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
          <button type="button" onClick={() => router.push("/signup/child")} className="min-h-11 w-fit text-sm text-leaf-dark">
            {copy.parent.children.addChild}
          </button>
        </section>

        <section className={CARD}>
          <h2 className="font-display text-[22px] text-ink">{copy.parent.consents.title}</h2>
          {OPTIONAL_CONSENTS.map((key) => {
            const entry = consents[key];
            return (
              <div key={key} className="flex items-center gap-2.5">
                <div className="flex flex-1 flex-col">
                  <p className="text-[15px] text-ink">{copy.parent.consents.labels[key]}</p>
                  <p className="text-xs text-ink-soft">{entry.agreed ? agreedLabel(entry.at) : copy.parent.consents.offAt}</p>
                </div>
                <Toggle checked={entry.agreed} label={copy.parent.consents.labels[key]} onChange={() => handleToggleConsent(key, !entry.agreed)} />
              </div>
            );
          })}
          <button type="button" onClick={() => setShowRequired((v) => !v)} className="min-h-11 w-fit text-left text-[13px] text-ink-soft">
            {showRequired ? copy.parent.consents.requiredClose : copy.parent.consents.requiredLink}
          </button>
          {showRequired
            ? LOCKED_CONSENTS.map((key) => (
                <div key={key} className="flex items-center justify-between text-sm text-ink">
                  <span>{copy.parent.consents.labels[key]}</span>
                  <span className="text-xs text-ink-soft">{copy.parent.consents.locked}</span>
                </div>
              ))
            : null}
        </section>
      </div>
    </Stage>
  );
}
