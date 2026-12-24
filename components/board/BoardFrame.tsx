import type { ReactNode } from "react";

type BoardFrameProps = {
  /** 칠판 면(624×500) 안에 들어갈 것. 보통 BoardCanvas */
  children: ReactNode;
};

// 판서하기(C2)의 칠판: 나무 틀 → 안쪽 선 → 초록 칠판 면, 아래에 분필 받침과 분필, 지우개 (시안 C2).
// 실제 판서 화면과 튜토리얼이 같이 쓴다. 도화지 좌표(1024×768)로 놓인다.
export function BoardFrame({ children }: BoardFrameProps) {
  return (
    <div className="absolute left-[120px] top-[72px] h-[568px] w-[656px] rounded-[40px] bg-wood drop-shadow-[0_16px_16px_rgba(74,51,38,0.32)]">
      <div className="absolute left-2 top-2 h-[516px] w-[640px] rounded-[34px] bg-wood-light" />
      <div className="absolute left-4 top-4 h-[500px] w-[624px] overflow-hidden rounded-[28px] bg-board">{children}</div>

      {/* 분필 받침, 분필, 지우개 (장식) */}
      <div className="pointer-events-none absolute left-12 top-[524px] h-[22px] w-[560px] rounded-[11px] bg-wood-dark" aria-hidden />
      {[
        { left: 89, top: 514, color: "bg-chalk", rotate: "rotate-3" },
        { left: 134, top: 512, color: "bg-chalk-yellow", rotate: "-rotate-[4deg]" },
        { left: 177, top: 514, color: "bg-chalk-pink", rotate: "rotate-3" },
        { left: 222, top: 512, color: "bg-sky", rotate: "-rotate-[4deg]" },
      ].map((chalk) => (
        <div key={chalk.left} className="pointer-events-none absolute" style={{ left: chalk.left, top: chalk.top }} aria-hidden>
          <div className={`h-3 w-[34px] rounded-md ${chalk.color} ${chalk.rotate}`} />
        </div>
      ))}
      <div className="pointer-events-none absolute left-[496px] top-[506px] h-[26px] w-[66px] overflow-hidden rounded-lg bg-wood-light" aria-hidden>
        <div className="absolute left-0 top-4 h-2.5 w-[66px] rounded bg-ink opacity-60" />
      </div>
    </div>
  );
}
