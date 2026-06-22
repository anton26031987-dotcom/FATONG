import type { RestaurantClient } from "./restaurantClient";

export const mockRestaurantClient: RestaurantClient = {
  listAlternatives: async (citySegmentId) => [
    {
      id: `alt-${citySegmentId}-jiangxi`,
      citySegmentId,
      name: "本地江西小馆",
      priority: "wantEat",
      cuisine: "江西菜",
      dishes: ["米粉", "瓦罐汤"],
      dishOptions: [
        { name: "瓦罐汤", spiceLevel: "none", childFriendly: true },
        { name: "米粉", spiceLevel: "mild", childFriendly: true }
      ],
      environmentType: "restaurant",
      rating: 4.6,
      childFriendlyStatus: "confirmed",
      budgetImpact: 260,
      extraCommuteMinutes: 12
    },
    {
      id: `alt-${citySegmentId}-local`,
      citySegmentId,
      name: "当地特色家常菜",
      priority: "wantEat",
      cuisine: "本地菜",
      dishes: ["清炒时蔬", "鸡汤"],
      dishOptions: [
        { name: "清炒时蔬", spiceLevel: "none", childFriendly: true },
        { name: "鸡汤", spiceLevel: "none", childFriendly: true }
      ],
      environmentType: "restaurant",
      rating: 4.7,
      childFriendlyStatus: "confirmed",
      budgetImpact: 300,
      extraCommuteMinutes: 18
    }
  ],
  listSnacks: async (citySegmentId) => [
    {
      id: `snack-${citySegmentId}-local`,
      citySegmentId,
      name: "顺路特色小吃",
      priority: "optionalEat",
      cuisine: "小吃",
      dishes: ["米糕"],
      dishOptions: [{ name: "米糕", spiceLevel: "none", childFriendly: true }],
      environmentType: "streetSnack",
      rating: 4.4,
      childFriendlyStatus: "confirmed",
      detourMinutes: 8,
      representativeReason: "当地代表性小吃，绕行不超过 10 分钟"
    }
  ]
};
