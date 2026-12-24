import { describe, expect, it } from "vitest";
import {
  isAllowedStudentName,
  isValidEmail,
  isValidGuardianName,
  isValidNickname,
  isValidPassword,
  isValidPhone,
} from "@/lib/rules/signupValidation";

describe("signupValidation", () => {
  it("guardian name must be 2-20 chars", () => {
    expect(isValidGuardianName("김")).toBe(false);
    expect(isValidGuardianName("김선생")).toBe(true);
    expect(isValidGuardianName("가".repeat(21))).toBe(false);
  });

  it("email must look like an email", () => {
    expect(isValidEmail("a@b.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
  });

  it("password must be at least 8 chars", () => {
    expect(isValidPassword("short1")).toBe(false);
    expect(isValidPassword("longenough1")).toBe(true);
  });

  it("phone must look like a Korean mobile number", () => {
    expect(isValidPhone("010-1234-5678")).toBe(true);
    expect(isValidPhone("123")).toBe(false);
  });

  it("nickname must be 1-8 chars", () => {
    expect(isValidNickname("")).toBe(false);
    expect(isValidNickname("별빛")).toBe(true);
    expect(isValidNickname("가".repeat(9))).toBe(false);
  });

  it("student name rejects phone numbers and bad words", () => {
    expect(isAllowedStudentName("다람이")).toBe(true);
    expect(isAllowedStudentName("010-1234-5678")).toBe(false);
    expect(isAllowedStudentName("바보다람쥐")).toBe(false);
  });
});
