// A7-2 아이 비밀번호 규칙: 숫자 4자리. 같은 숫자 4개(1111)와 이어진 숫자(1234, 4321)는 정할 수 없다.
export const PIN_LENGTH = 4;

export type PinProblem = "format" | "same" | "sequence";

export function pinProblem(pin: string): PinProblem | null {
  if (!/^\d{4}$/.test(pin)) return "format";
  const digits = [...pin].map(Number);
  if (digits.every((d) => d === digits[0])) return "same";
  const step = digits[1] - digits[0];
  if ((step === 1 || step === -1) && digits.every((d, i) => i === 0 || d - digits[i - 1] === step)) return "sequence";
  return null;
}
