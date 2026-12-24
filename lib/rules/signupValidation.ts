// A2~A5의 입력 규칙 (docs/screens.md A2, A5, A9).

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_DIGIT_RE = /^01[0-9]{8,9}$/;

export function isValidGuardianName(name: string): boolean {
  return name.trim().length >= 2 && name.trim().length <= 20;
}

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function isValidPassword(password: string): boolean {
  return password.length >= 8;
}

export function isValidPhone(phone: string): boolean {
  return PHONE_DIGIT_RE.test(phone.replace(/[^0-9]/g, ""));
}

export function isValidNickname(nickname: string): boolean {
  const trimmed = nickname.trim();
  return trimmed.length >= 1 && trimmed.length <= 8;
}

const REJECTED_NAME_PATTERNS = [/\d{2,4}-?\d{3,4}-?\d{4}/, /바보/, /멍청/, /죽어/, /병신/];

// 전화번호나 나쁜 말이 들어간 이름은 저장하지 않는다 (A9 규칙). 자리표시 목록이며 실제 필터는 팀이 정한다.
export function isAllowedStudentName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 8) return false;
  return !REJECTED_NAME_PATTERNS.some((pattern) => pattern.test(trimmed));
}
