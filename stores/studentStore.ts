"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { api } from "@/lib/api";
import type { StudentAnimal } from "@/content/students";

// 지금 아이가 고른 학생 동물. 3D 학생을 그리는 곳이 어디서든 같은 동물을 보여 주려고 한 번만 읽어 둔다.
type StudentState = {
  animal: StudentAnimal | null;
  loaded: boolean;
  load: () => Promise<void>;
  set: (animal: StudentAnimal | null) => void;
};

export const useStudentStore = create<StudentState>((set, get) => ({
  animal: null,
  loaded: false,
  async load() {
    if (get().loaded) return;
    set({ loaded: true });
    const id = await api.getCurrentChildId();
    if (!id) return;
    const child = (await api.getChildren()).find((c) => c.id === id);
    set({ animal: child?.student?.animal ?? null });
  },
  set: (animal) => set({ animal, loaded: true }),
}));

// 학생 동물을 읽는다. 아직 고르지 않았거나 읽는 중이면 곰을 보여 준다.
export function useStudentAnimal(): StudentAnimal {
  const animal = useStudentStore((s) => s.animal);
  const load = useStudentStore((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);
  return animal ?? "bear";
}
