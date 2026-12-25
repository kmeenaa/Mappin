import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  mockAllChildren,
  mockChildrenForGuardian,
  mockConsumeConnectCode,
  mockCreateChild,
  mockCreateConnectCode,
  mockCreateStudent,
  mockDevSetCharacters,
  mockUpdateStudentName,
  mockGetChild,
  mockMarkPracticeDone,
  mockMarkWelcomed,
  mockSetChildPin,
  mockVerifyChildPin,
} from "@/lib/api/mock/children";

beforeEach(() => {
  localStorage.clear();
});

describe("mockCreateChild", () => {
  it("보호자가 만든 아이를 돌려주고, 그 보호자 목록에만 들어간다", () => {
    const child = mockCreateChild("guardian-1", { nickname: "별이", teacher: "boy", voiceAllowed: true, friendsAllowed: false });
    expect(child.nickname).toBe("별이");
    expect(child.grade).toBe(5);
    expect(child.student).toBeNull();
    expect(mockChildrenForGuardian("guardian-1").map((c) => c.id)).toContain(child.id);
    expect(mockChildrenForGuardian("다른-보호자")).toHaveLength(0);
  });

  it("guardianId는 Child 타입에 노출되지 않는다", () => {
    const child = mockCreateChild("guardian-2", { nickname: "하늘", teacher: "boy", voiceAllowed: false, friendsAllowed: false });
    expect("guardianId" in child).toBe(false);
  });
});

describe("mockAllChildren", () => {
  it("첫 호출에서 씨앗 아이(child-1)가 보인다", () => {
    expect(mockAllChildren().map((c) => c.id)).toContain("child-1");
  });
});

describe("mockGetChild", () => {
  it("모르는 id면 오류를 던진다", () => {
    expect(() => mockGetChild("없는-아이")).toThrow();
  });
});

describe("아이 상태 갱신", () => {
  it("환영/연습수업/학생만들기를 순서대로 반영한다", () => {
    const child = mockCreateChild("guardian-3", { nickname: "구름", teacher: "boy", voiceAllowed: true, friendsAllowed: true });
    expect(child.welcomedAt).toBeNull();

    const welcomed = mockMarkWelcomed(child.id);
    expect(welcomed.welcomedAt).not.toBeNull();
    // A8만 마쳐서는 학생이 생기지 않는다. A10에서 고른다.
    expect(welcomed.student).toBeNull();

    const withStudent = mockCreateStudent(child.id, "rabbit", "구름이");
    expect(withStudent.student).toEqual({ animal: "rabbit", name: "구름이" });

    const practiceDone = mockMarkPracticeDone(child.id);
    expect(practiceDone.practiceDoneAt).not.toBeNull();
    // 다른 필드는 그대로 남아 있어야 한다.
    expect(practiceDone.student?.name).toBe("구름이");
    expect(practiceDone.welcomedAt).not.toBeNull();
  });
});

describe("학생 고르기 (A10)", () => {
  const input = { nickname: "솔이", teacher: "boy" as const, voiceAllowed: true, friendsAllowed: false };

  it("이미 고른 아이는 동물을 바꿀 수 없다", () => {
    const child = mockCreateChild("guardian-pet", input);
    mockCreateStudent(child.id, "cat", "나비");
    expect(() => mockCreateStudent(child.id, "bear", "별이")).toThrow();
    expect(mockGetChild(child.id).student?.animal).toBe("cat");
  });

  it("비었거나 걸러지는 이름은 저장하지 않는다", () => {
    const child = mockCreateChild("guardian-pet-2", input);
    expect(() => mockCreateStudent(child.id, "bear", "   ")).toThrow();
    expect(() => mockCreateStudent(child.id, "bear", "010-1234-5678")).toThrow();
    expect(mockGetChild(child.id).student).toBeNull();
  });
});

describe("학생 이름 바꾸기 (B8)", () => {
  const input = { nickname: "솔이", teacher: "boy" as const, voiceAllowed: true, friendsAllowed: false };

  it("이름만 바뀌고 동물은 그대로다", () => {
    const child = mockCreateChild("guardian-rename", input);
    mockCreateStudent(child.id, "penguin", "뽀로");
    const renamed = mockUpdateStudentName(child.id, " 하늘 ");
    expect(renamed.student).toEqual({ animal: "penguin", name: "하늘" });
  });

  it("학생이 없거나 걸러지는 이름이면 바꾸지 않는다", () => {
    const child = mockCreateChild("guardian-rename-2", input);
    expect(() => mockUpdateStudentName(child.id, "하늘")).toThrow();
    mockCreateStudent(child.id, "cat", "나비");
    expect(() => mockUpdateStudentName(child.id, "")).toThrow();
    expect(() => mockUpdateStudentName(child.id, "바보")).toThrow();
    expect(mockGetChild(child.id).student?.name).toBe("나비");
  });
});

describe("아이 비밀번호", () => {
  const input = { nickname: "콩이", teacher: "boy" as const, voiceAllowed: true, friendsAllowed: false };

  it("처음에는 hasPin이 false이고, 정하면 true가 된다", () => {
    const child = mockCreateChild("guardian-pin", input);
    expect(child.hasPin).toBe(false);
    expect(mockSetChildPin(child.id, "1357").hasPin).toBe(true);
  });

  it("맞는 번호만 통과하고, 비밀번호 원본과 해시는 아이 정보에 나오지 않는다", () => {
    const child = mockCreateChild("guardian-pin2", input);
    mockSetChildPin(child.id, "1357");
    expect(mockVerifyChildPin(child.id, "1357")).toBe(true);
    expect(mockVerifyChildPin(child.id, "1358")).toBe(false);
    const json = JSON.stringify(mockGetChild(child.id));
    expect(json).not.toContain("1357");
    expect(json).not.toContain("pinHash");
    expect(localStorage.getItem("mappin:children")).not.toContain("1357");
  });

  it("비밀번호를 정하지 않은 아이는 어떤 번호도 통과하지 못한다", () => {
    const child = mockCreateChild("guardian-pin3", input);
    expect(mockVerifyChildPin(child.id, "1357")).toBe(false);
  });

  it("1111이나 1234 같은 약한 번호는 정할 수 없다", () => {
    const child = mockCreateChild("guardian-pin4", input);
    expect(() => mockSetChildPin(child.id, "1111")).toThrow();
    expect(() => mockSetChildPin(child.id, "1234")).toThrow();
    expect(mockGetChild(child.id).hasPin).toBe(false);
  });
});

describe("기기 연결 코드", () => {
  const input = { nickname: "콩이", teacher: "girl" as const, voiceAllowed: true, friendsAllowed: false };

  it("6자리 숫자이고, 맞는 코드는 아이와 보호자를 알려 주며 한 번만 쓸 수 있다", () => {
    const child = mockCreateChild("guardian-code", input);
    const { code } = mockCreateConnectCode(child.id);
    expect(code).toMatch(/^\d{6}$/);
    const found = mockConsumeConnectCode(code);
    expect(found?.child.id).toBe(child.id);
    expect(found?.guardianId).toBe("guardian-code");
    expect(mockConsumeConnectCode(code)).toBeNull();
  });

  it("새 코드를 받으면 앞의 코드는 쓸 수 없다", () => {
    const child = mockCreateChild("guardian-code2", input);
    const first = mockCreateConnectCode(child.id).code;
    let second = mockCreateConnectCode(child.id).code;
    while (second === first) second = mockCreateConnectCode(child.id).code;
    expect(mockConsumeConnectCode(first)).toBeNull();
    expect(mockConsumeConnectCode(second)).not.toBeNull();
  });

  it("10분이 지난 코드와 모르는 코드는 null이다", () => {
    const child = mockCreateChild("guardian-code3", input);
    const { code } = mockCreateConnectCode(child.id);
    const now = Date.now();
    const spy = vi.spyOn(Date, "now").mockReturnValue(now + 11 * 60_000);
    expect(mockConsumeConnectCode(code)).toBeNull();
    spy.mockRestore();
    expect(mockConsumeConnectCode("000000" === code ? "999999" : "000000")).toBeNull();
  });
});

describe("mockDevSetCharacters (개발자 모드)", () => {
  it("선생님 모습과 학생 동물을 바로 바꾸고, 학생 이름은 그대로 둔다", () => {
    const child = mockCreateChild("guardian-1", { nickname: "별이", teacher: "boy", voiceAllowed: true, friendsAllowed: false });
    mockCreateStudent(child.id, "bear", "별이");
    const next = mockDevSetCharacters(child.id, { teacher: "girl2", studentAnimal: "cat" });
    expect(next.teacher).toBe("girl2");
    expect(next.student).toEqual({ animal: "cat", name: "별이" });
  });

  it("학생을 null로 두면 아직 고르지 않은 상태가 된다", () => {
    const child = mockCreateChild("guardian-1", { nickname: "별이", teacher: "boy", voiceAllowed: true, friendsAllowed: false });
    mockCreateStudent(child.id, "bear", "별이");
    expect(mockDevSetCharacters(child.id, { studentAnimal: null }).student).toBeNull();
  });
});
