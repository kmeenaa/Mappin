import { create } from "zustand";
import type { ConsentSelections } from "@/lib/api/client";

// A2~A4를 지나는 동안의 임시 상태. 가입은 A4가 끝날 때만 완료된다 (docs/screens.md A2).
type SignupDraft = {
  name: string;
  email: string;
  password: string;
  consents: ConsentSelections;
  phone: string;
};

type SignupStoreState = {
  draft: SignupDraft;
  setAccount: (input: { name: string; email: string; password: string }) => void;
  setConsents: (consents: ConsentSelections) => void;
  setPhone: (phone: string) => void;
  reset: () => void;
};

const emptyDraft: SignupDraft = {
  name: "",
  email: "",
  password: "",
  consents: { terms: false, childData: false, voice: false, research: false, friendsVisibility: false },
  phone: "",
};

export const useSignupStore = create<SignupStoreState>((set) => ({
  draft: emptyDraft,
  setAccount(input) {
    set((state) => ({ draft: { ...state.draft, ...input } }));
  },
  setConsents(consents) {
    set((state) => ({ draft: { ...state.draft, consents } }));
  },
  setPhone(phone) {
    set((state) => ({ draft: { ...state.draft, phone } }));
  },
  reset() {
    set({ draft: emptyDraft });
  },
}));
