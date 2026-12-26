// 홈 하늘에 천천히 떠 다니는 구름. 장식이라 눌리지 않고, 움직임을 줄이는 설정이면 멈춰 있는다.
// 구름은 왼쪽 밖에서 시작해 오른쪽으로 흘러가며, 처음부터 흩어져 있도록 시작 시간을 어긋나게 둔다.
const CLOUDS = [
  { top: 36, width: 150, duration: 95, delay: -12, opacity: 0.95 },
  { top: 96, width: 110, duration: 70, delay: -48, opacity: 0.85 },
  { top: 150, width: 180, duration: 120, delay: -80, opacity: 0.9 },
  { top: 64, width: 90, duration: 60, delay: -30, opacity: 0.75 },
];

function Cloud({ width }: { width: number }) {
  return (
    <svg width={width} height={width * 0.5} viewBox="0 0 120 60" fill="#ffffff" aria-hidden>
      <ellipse cx="60" cy="42" rx="52" ry="14" />
      <circle cx="38" cy="32" r="18" />
      <circle cx="62" cy="24" r="22" />
      <circle cx="84" cy="34" r="16" />
    </svg>
  );
}

export function SkyClouds() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {CLOUDS.map((cloud, i) => (
        <div
          key={i}
          className="cloud-drift absolute"
          style={{
            left: -260,
            top: cloud.top,
            opacity: cloud.opacity,
            animationDuration: `${cloud.duration}s`,
            animationDelay: `${cloud.delay}s`,
          }}
        >
          <Cloud width={cloud.width} />
        </div>
      ))}
    </div>
  );
}
