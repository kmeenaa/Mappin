import Image from "next/image";
import type { ReactNode } from "react";
import { copy } from "@/content/copy";

type NoteBookProps = {
  todayQuestion: string;
  pageRange?: string;
  /** 오른쪽 장 위쪽: 단어 입력칸, 만든 카드 */
  rightPage: ReactNode;
  /** 오른쪽 장 아래: 안내 글과 "판서하러 가기" 버튼 */
  footer: ReactNode;
};

// 선생님 노트(시안 C1). 실제 노트 화면(C1)과 튜토리얼(TU2, TU3)이 같이 쓴다. 도화지 좌표(1024×768)로 놓인다.
export function NoteBook({ todayQuestion, pageRange, rightPage, footer }: NoteBookProps) {
  return (
    <>
      {/* 탭: 노트 / 지난 판서 */}
      <div className="absolute left-[600px] top-[58px] rounded-t-[16px] bg-leaf-dark px-[18px] pb-[12px] pt-[10px] font-display text-[16px] text-paper">
        {copy.keywords.tabNote}
      </div>
      <div className="absolute left-[670px] top-[58px] rounded-t-[16px] bg-sky px-[18px] pb-[12px] pt-[10px] font-display text-[16px] text-ink">
        {copy.keywords.tabPastBoard}
      </div>

      {/* 노트 표지 */}
      <div className="absolute left-[56px] top-[96px] h-[588px] w-[912px] rounded-[40px] bg-leaf-dark drop-shadow-[0_16px_16px_rgba(74,51,38,0.3)]">
        <div className="absolute left-[884px] top-[30px] h-[520px] w-5 rounded-[10px] border-2 border-wood-light bg-cream" />

        {/* 노트 속지 */}
        <div className="absolute left-3 top-[10px] h-[560px] w-[880px] overflow-hidden rounded-[30px] bg-paper">
          <div className="absolute left-[432px] top-0 h-[560px] w-4 bg-cream" />
          <div className="absolute left-[439px] top-4 h-[528px] w-0 border-l-2 border-dashed border-wood-light" />

          {/* 왼쪽 장: 오늘의 질문 */}
          <div className="absolute left-5 top-5 h-[270px] w-[396px] overflow-hidden rounded-[24px] bg-meadow">
            <Image src="/images/note-wave.svg" alt="" width={396} height={40} className="absolute left-0 top-[236px] h-10 w-[396px] max-w-none" />
            <div className="absolute left-[158px] top-6 flex size-20 items-center justify-center rounded-[24px] bg-paper font-display text-[44px] text-leaf-dark">
              ?
            </div>
            <span className="absolute left-1/2 top-[118px] -translate-x-1/2 whitespace-nowrap rounded-full bg-leaf-dark px-3 py-1 text-[13px] text-paper">
              {copy.keywords.todayQuestionLabel}
            </span>
            <p className="absolute left-1/2 top-[156px] w-[340px] -translate-x-1/2 text-center font-display text-[24px] leading-normal text-ink">
              {todayQuestion}
            </p>
          </div>

          <div className="absolute left-7 top-[310px] flex gap-2">
            {pageRange ? <span className="rounded-full bg-cream px-3 py-1 text-[14px] text-ink">{pageRange}</span> : null}
            <span className="rounded-full bg-sun px-3 py-1 text-[14px] text-ink">{copy.keywords.minCardsBadge}</span>
          </div>
          <p className="absolute left-7 top-[356px] w-[380px] text-[15px] text-ink-soft">{copy.keywords.bookHint}</p>
          <Image src="/images/note-sprout.svg" alt="" width={80} height={56} className="absolute left-[178px] top-[484px]" />

          {/* 오른쪽 장 */}
          <div className="absolute left-[472px] top-7 flex w-[384px] flex-col gap-[14px]">{rightPage}</div>
          <div className="absolute left-[472px] top-[486px] flex w-[384px] items-center justify-end gap-4">{footer}</div>
        </div>
      </div>
    </>
  );
}

// 노트의 카드 한 장. 실제 화면에서는 누르면 고치고, 튜토리얼에서는 보기만 한다.
export const NOTE_CARD_CLASS =
  "rounded-[16px] border-[2.5px] border-wood-dark bg-paper px-[18px] py-[10px] font-display text-[20px] text-ink shadow-[0_3px_0_#8f5933]";

// 튜토리얼에서 보여 주는 입력칸 모양(실제 입력칸은 components/board/CardInput.tsx의 note)
export const NOTE_INPUT_CLASS =
  "min-h-11 rounded-full border-2 border-dashed border-wood-light bg-cream px-5 py-3.5 text-[16px] text-ink";
