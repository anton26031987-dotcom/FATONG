import { create } from "zustand";
import { validateFamilyMember, validateMemberDeletion } from "@/domain/memberRules";
import { createCloudbaseRepository } from "@/services/storage/cloudbaseRepository";
import type { FamilyMember } from "@/domain/types";
import type { AppRepository } from "@/services/storage/repositories";

interface MemberState {
  repository: AppRepository;
  members: FamilyMember[];
  status: "idle" | "loading" | "saving" | "error";
  errors: string[];
  setRepository: (repository: AppRepository) => void;
  loadMembers: (ownerId: string) => Promise<void>;
  saveMember: (member: FamilyMember) => Promise<boolean>;
  deleteMember: (memberId: string) => Promise<void>;
  getMember: (memberId: string) => FamilyMember | undefined;
}

export const useMemberStore = create<MemberState>((set, get) => ({
  repository: createCloudbaseRepository(),
  members: [],
  status: "idle",
  errors: [],
  setRepository: (repository) => set({ repository }),
  loadMembers: async (ownerId) => {
    set({ status: "loading", errors: [] });
    try {
      const members = await get().repository.listFamilyMembers(ownerId);
      set({ members, status: "idle" });
    } catch {
      set({ status: "error", errors: ["成员档案加载失败"] });
    }
  },
  saveMember: async (member) => {
    const household = upsertById(get().members, member);
    const validation = validateFamilyMember(member, household);
    if (!validation.valid) {
      set({ status: "error", errors: validation.errors });
      return false;
    }
    set({ status: "saving", errors: [] });
    try {
      await get().repository.saveFamilyMember(member);
      set({ members: household, status: "idle" });
      return true;
    } catch {
      set({ status: "error", errors: ["成员档案保存失败"] });
      return false;
    }
  },
  deleteMember: async (memberId) => {
    const validation = validateMemberDeletion(get().members, memberId);
    if (!validation.valid) {
      set({ status: "error", errors: validation.errors });
      return;
    }
    set({ status: "saving", errors: [] });
    try {
      await get().repository.deleteFamilyMember(memberId);
      set((state) => ({
        members: state.members.filter((member) => member.id !== memberId),
        status: "idle"
      }));
    } catch {
      set({ status: "error", errors: ["成员档案删除失败"] });
    }
  },
  getMember: (memberId) => get().members.find((member) => member.id === memberId)
}));

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  return [...items.filter((existing) => existing.id !== item.id), item];
}
