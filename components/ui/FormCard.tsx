type FormCardProps = {
  children: React.ReactNode;
  className?: string;
};

// Figma 카드: paper 배경, wood-light 2px 테두리, 32px 모서리, 36px 안쪽 여백, 큰 그림자. 폭은 className으로 정한다.
export function FormCard({ children, className = "max-w-[480px]" }: FormCardProps) {
  return (
    <div
      className={`flex w-full flex-col gap-4 rounded-[32px] border-2 border-wood-light bg-paper p-9 shadow-[0px_16px_32px_0px_#4a332647] ${className}`}
    >
      {children}
    </div>
  );
}
