import Image from "next/image";

type ToggleProps = {
  checked: boolean;
  onChange?: () => void;
  label: string;
  disabled?: boolean;
};

// Figma 토글/켜짐, 토글/꺼짐 그림(56x32)을 쓰는 스위치.
export function Toggle({ checked, onChange, label, disabled = false }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="relative h-8 w-14 shrink-0 disabled:cursor-default"
    >
      <Image src={checked ? "/images/toggle-on.svg" : "/images/toggle-off.svg"} alt="" width={56} height={32} />
    </button>
  );
}
