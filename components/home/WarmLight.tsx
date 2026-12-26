import { rgba, type SkyLook } from "@/lib/rules/timeOfDay";

// 따뜻한 조명: 시각에 따라 달라지는 전체 색 + 왼쪽 위 햇살 + 가장자리를 살짝 어둡게 하는 빛.
// 누를 수 있는 것은 가리지 않는다(도화지 밖 여백까지 덮는다).
export function WarmLight({ look }: { look: SkyLook }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute"
      style={{
        left: -3000,
        top: -3000,
        width: 7024,
        height: 6768,
        backgroundColor: rgba(look.tint),
        backgroundImage: `radial-gradient(ellipse 1300px 900px at 2900px 3050px, ${rgba(look.glow)}, ${rgba([look.glow[0], look.glow[1], look.glow[2], 0])} 70%), radial-gradient(ellipse 1500px 1100px at 3512px 3384px, rgba(255,240,210,0) 55%, rgba(120,70,30,0.16) 100%)`,
      }}
    />
  );
}
