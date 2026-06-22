import { beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_MEMBERS } from "@/domain/fixtures";
import { createFamilyMember } from "@/domain/memberRules";
import { createMemoryStorage, LocalRepository } from "@/services/storage/localRepository";
import { useMemberStore } from "@/store/memberStore";

describe("member store deletion rules", () => {
  beforeEach(() => {
    useMemberStore.setState({
      repository: new LocalRepository(createMemoryStorage()),
      members: [],
      status: "idle",
      errors: []
    });
  });

  it("blocks deleting the only adult when a child remains", async () => {
    const adult = { ...SAMPLE_MEMBERS[0]!, id: "adult-owner", ownerId: "user-demo" };
    const child = createFamilyMember({
      ownerId: "user-demo",
      name: "Son",
      relationship: "son",
      age: 11,
      guardianRelation: "parents"
    });
    useMemberStore.setState({ members: [adult, child] });

    await useMemberStore.getState().deleteMember(adult.id);

    expect(useMemberStore.getState().members).toHaveLength(2);
    expect(useMemberStore.getState().errors).toContain("至少保留一名成年人，或先删除/调整儿童档案");
  });

  it("allows deleting one adult when another adult remains", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const firstAdult = { ...SAMPLE_MEMBERS[0]!, id: "adult-owner", ownerId: "user-demo" };
    const secondAdult = createFamilyMember({
      ownerId: "user-demo",
      name: "Wife",
      relationship: "wife",
      age: 36
    });
    const child = createFamilyMember({
      ownerId: "user-demo",
      name: "Daughter",
      relationship: "daughter",
      age: 9,
      guardianRelation: "parents"
    });
    await repository.saveFamilyMember(firstAdult);
    await repository.saveFamilyMember(secondAdult);
    await repository.saveFamilyMember(child);
    useMemberStore.setState({ repository, members: [firstAdult, secondAdult, child] });

    await useMemberStore.getState().deleteMember(firstAdult.id);

    expect(useMemberStore.getState().members.map((member) => member.id)).toEqual([secondAdult.id, child.id]);
  });
});
