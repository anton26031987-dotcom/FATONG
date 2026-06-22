import { describe, expect, it } from "vitest";
import { SAMPLE_MEMBERS } from "@/domain/fixtures";
import {
  createFamilyMember,
  getRestaurantBlockingReasons,
  restaurantHasFoodForAll,
  validateChildrenHaveAdult,
  validateMemberDeletion,
  validateFamilyMember
} from "@/domain/memberRules";

describe("family member rules", () => {
  it("requires child members to have an adult household member", () => {
    const child = createFamilyMember({
      ownerId: "user-demo",
      name: "Daughter",
      relationship: "daughter",
      age: 9,
      guardianRelation: "parents"
    });

    expect(validateFamilyMember(child, [child]).valid).toBe(false);
    expect(validateFamilyMember(child, [SAMPLE_MEMBERS[0]!, child]).valid).toBe(true);
    expect(validateChildrenHaveAdult([child]).errors).toContain("儿童必须跟随至少一名成年人");
  });

  it("rejects restaurants that conflict with disliked cuisines", () => {
    const wife = createFamilyMember({
      ownerId: "user-demo",
      name: "Wife",
      relationship: "wife",
      age: 36,
      dislikedCuisines: ["上海菜"],
      dislikedFoods: ["肥肉"],
      cuisinePreferences: ["江西菜"]
    });

    const reasons = getRestaurantBlockingReasons(wife, {
      cuisine: "上海菜",
      childFriendlyStatus: "confirmed",
      dishes: ["红烧肉"]
    });

    expect(reasons).toContain("不喜欢上海菜");
    expect(restaurantHasFoodForAll([wife], { cuisine: "江西菜", childFriendlyStatus: "confirmed" })).toBe(true);
  });

  it("requires every member to have safe food at the same restaurant", () => {
    const wife = createFamilyMember({
      ownerId: "user-demo",
      name: "Wife",
      relationship: "wife",
      age: 36,
      dislikedFoods: ["肥肉"],
      cuisinePreferences: ["江西菜"]
    });
    const son = SAMPLE_MEMBERS[2]!;

    expect(
      restaurantHasFoodForAll([wife, son], {
        cuisine: "川菜",
        childFriendlyStatus: "notFriendly",
        dishes: ["肥肉"]
      })
    ).toBe(false);
    expect(
      restaurantHasFoodForAll([wife, son], {
        cuisine: "江西菜",
        childFriendlyStatus: "confirmed",
        dishes: ["瓦罐汤", "米粉"],
        dishOptions: [{ name: "瓦罐汤", spiceLevel: "none", childFriendly: true }]
      })
    ).toBe(true);
  });

  it("blocks deleting the only adult while children remain", () => {
    const adult = SAMPLE_MEMBERS[0]!;
    const child = createFamilyMember({
      ownerId: "user-demo",
      name: "Son",
      relationship: "son",
      age: 11,
      guardianRelation: "parents"
    });
    const secondAdult = createFamilyMember({
      ownerId: "user-demo",
      name: "Wife",
      relationship: "wife",
      age: 36
    });

    expect(validateMemberDeletion([adult, child], adult.id).valid).toBe(false);
    expect(validateMemberDeletion([adult, secondAdult, child], adult.id).valid).toBe(true);
    expect(validateMemberDeletion([adult, child], child.id).valid).toBe(true);
  });
});
