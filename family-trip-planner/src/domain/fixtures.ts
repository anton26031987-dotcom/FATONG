import type { FamilyMember, Trip } from "./types";

const DEFAULT_ADULT_STAMINA = {
  continuousHoursLimit: 4,
  restMinutesMin: 30,
  restMinutesMax: 60,
  afterRestHoursLimit: 2,
  dailyHoursLimit: 8
};

export const SAMPLE_MEMBERS: FamilyMember[] = [
  {
    id: "member-owner",
    ownerId: "user-demo",
    name: "负责人",
    relationship: "本人",
    age: 38,
    isAdult: true,
    staminaRules: DEFAULT_ADULT_STAMINA,
    allergies: [],
    dietaryRestrictions: [],
    cuisinePreferences: ["川菜"],
    spiceLevel: "mild",
    dislikedFoods: [],
    dislikedCuisines: []
  },
  {
    id: "member-wife",
    ownerId: "user-demo",
    name: "妻子",
    relationship: "妻子",
    age: 36,
    isAdult: true,
    staminaRules: {
      ...DEFAULT_ADULT_STAMINA,
      continuousHoursLimit: 6
    },
    allergies: [],
    dietaryRestrictions: ["肥肉"],
    cuisinePreferences: ["江西菜"],
    spiceLevel: "mild",
    dislikedFoods: ["肥肉"],
    dislikedCuisines: ["上海菜"]
  },
  {
    id: "member-son",
    ownerId: "user-demo",
    name: "儿子",
    relationship: "儿子",
    age: 11,
    isAdult: false,
    guardianRelation: "父母",
    staminaRules: {
      ...DEFAULT_ADULT_STAMINA,
      continuousHoursLimit: 5
    },
    allergies: [],
    dietaryRestrictions: [],
    cuisinePreferences: [],
    spiceLevel: "none",
    dislikedFoods: [],
    dislikedCuisines: []
  }
];

export const SAMPLE_TRIP: Trip = {
  id: "trip-chengdu-demo",
  ownerId: "user-demo",
  title: "成都家庭旅行",
  startDate: "2026-08-01",
  endDate: "2026-08-04",
  status: "draft",
  pace: "leisure",
  defaultMealBudget: 600,
  personalizationEnabled: false,
  members: SAMPLE_MEMBERS,
  transportSegments: [
    {
      id: "transport-arrive",
      tripId: "trip-chengdu-demo",
      type: "flight",
      from: "上海",
      to: "成都",
      departureAt: "2026-08-01T08:00:00+08:00",
      arrivalAt: "2026-08-01T11:00:00+08:00",
      bufferRule: "飞机返程提前 2 小时到机场，另加通勤时间"
    }
  ],
  citySegments: [
    {
      id: "city-chengdu",
      tripId: "trip-chengdu-demo",
      cityName: "成都",
      startDate: "2026-08-01",
      endDate: "2026-08-04",
      hotelName: "已预订酒店",
      dailyMealBudget: 600,
      placeCandidates: [
        {
          id: "place-panda",
          citySegmentId: "city-chengdu",
          name: "熊猫基地",
          priority: "must",
          estimatedDurationMinutes: 180,
          source: "custom",
          confirmationStatus: "needsConfirmation"
        },
        {
          id: "place-dufu",
          citySegmentId: "city-chengdu",
          name: "杜甫草堂",
          priority: "must",
          estimatedDurationMinutes: 120,
          source: "custom",
          confirmationStatus: "needsConfirmation"
        },
        {
          id: "place-dujiangyan",
          citySegmentId: "city-chengdu",
          name: "都江堰",
          priority: "must",
          estimatedDurationMinutes: 180,
          source: "custom",
          confirmationStatus: "needsConfirmation"
        },
        {
          id: "place-qingcheng",
          citySegmentId: "city-chengdu",
          name: "青城山",
          priority: "want",
          estimatedDurationMinutes: 240,
          source: "custom",
          confirmationStatus: "needsConfirmation"
        }
      ],
      restaurantCandidates: [
        {
          id: "restaurant-huachizui",
          citySegmentId: "city-chengdu",
          name: "花吃嘴儿",
          priority: "mustEat",
          cuisine: "川菜",
          rating: 4.6,
          childFriendlyStatus: "needsConfirmation",
          budgetImpact: 300
        }
      ]
    }
  ],
  itineraryItems: [],
  createdAt: "2026-06-16T00:00:00+08:00",
  updatedAt: "2026-06-16T00:00:00+08:00"
};
