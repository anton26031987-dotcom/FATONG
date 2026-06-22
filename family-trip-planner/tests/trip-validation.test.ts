import { describe, expect, it } from "vitest";
import { suggestAccommodationArea } from "@/domain/accommodationSuggestion";
import { SAMPLE_MEMBERS } from "@/domain/fixtures";
import {
  buildTripDraft,
  createDefaultTransportBuffer,
  createTripMemberSnapshots,
  validateTripForGeneration,
  validateTripDraft
} from "@/domain/tripValidation";
import type { CitySegment, FamilyMember, TransportSegment } from "@/domain/types";

describe("trip draft validation", () => {
  it("creates a valid single-city draft and member snapshots", () => {
    const trip = buildTripDraft(createInput());
    const snapshots = createTripMemberSnapshots(trip);

    expect(trip.status).toBe("draft");
    expect(trip.citySegments).toHaveLength(1);
    expect(snapshots[0]?.snapshotData.name).toBe(SAMPLE_MEMBERS[0]!.name);
  });

  it("allows saving draft but blocks generation when places need confirmation", () => {
    const input = createInput({
      citySegments: [
        createCitySegment({
          placeCandidates: [
            {
              id: "place-panda",
              citySegmentId: "city-chengdu",
              name: "Panda Base",
              priority: "must",
              source: "custom",
              confirmationStatus: "needsConfirmation"
            }
          ]
        })
      ]
    });

    const result = validateTripDraft(input);

    expect(result.validDraft).toBe(true);
    expect(result.canGenerate).toBe(false);
    expect(result.pendingPlaceIds).toEqual(["place-panda"]);

    const trip = buildTripDraft(input);
    expect(validateTripForGeneration(trip)).toEqual(expect.objectContaining({ canGenerate: false, pendingPlaceIds: ["place-panda"] }));
  });

  it("updates an existing draft without changing its id or creation time", () => {
    const original = buildTripDraft(createInput({ now: "2026-07-01T00:00:00.000Z" }));
    const updated = buildTripDraft(
      createInput({
        title: "Updated Chengdu Trip",
        now: "2026-07-02T00:00:00.000Z",
        citySegments: [createCitySegment({ cityName: "Chengdu Downtown" })]
      }),
      original
    );

    expect(updated.id).toBe(original.id);
    expect(updated.createdAt).toBe(original.createdAt);
    expect(updated.updatedAt).toBe("2026-07-02T00:00:00.000Z");
    expect(updated.title).toBe("Updated Chengdu Trip");
    expect(updated.citySegments[0]?.tripId).toBe(original.id);
    expect(updated.citySegments[0]?.cityName).toBe("Chengdu Downtown");
  });

  it("rejects required input gaps and upper-limit violations", () => {
    const tooManyMembers: FamilyMember[] = Array.from({ length: 11 }, (_, index) => ({
      ...SAMPLE_MEMBERS[0]!,
      id: `member-${index}`
    }));
    const tooManyPlaces = Array.from({ length: 101 }, (_, index) => ({
      ...createCitySegment().placeCandidates[0]!,
      id: `place-${index}`,
      name: `Place ${index}`
    }));
    const tooManyRestaurants = Array.from({ length: 51 }, (_, index) => ({
      id: `restaurant-${index}`,
      citySegmentId: "city-chengdu",
      name: `Restaurant ${index}`,
      priority: "wantEat" as const,
      childFriendlyStatus: "needsConfirmation" as const
    }));

    const result = validateTripDraft(
      createInput({
        startDate: "2026-08-01",
        endDate: "2026-09-15",
        selectedMembers: tooManyMembers,
        citySegments: [createCitySegment({ placeCandidates: tooManyPlaces, restaurantCandidates: tooManyRestaurants })]
      })
    );

    expect(result.errors).toContain("旅行最长 30 天");
    expect(result.errors).toContain("同行成员最多 10 人");
    expect(result.errors).toContain("候选景点最多 100 个");
    expect(result.errors).toContain("指定餐厅最多 50 个");
  });

  it("requires arrival, return and intercity transport segments", () => {
    const noTransport = validateTripDraft(createInput({ transportSegments: [] }));
    const oneWaySingleCity = validateTripDraft(createInput({ transportSegments: [createTransportSegment("transport-arrive")] }));
    const roundTripSingleCity = validateTripDraft(
      createInput({ transportSegments: [createTransportSegment("transport-arrive"), createTransportSegment("transport-return")] })
    );
    const secondCity = createCitySegment({ id: "city-dujiangyan", cityName: "Dujiangyan" });
    const insufficientIntercity = validateTripDraft(createInput({ citySegments: [createCitySegment(), secondCity] }));
    const enoughTransport = validateTripDraft(
      createInput({
        citySegments: [createCitySegment(), secondCity],
        transportSegments: [
          createTransportSegment("transport-arrive"),
          createTransportSegment("transport-intercity"),
          createTransportSegment("transport-return")
        ]
      })
    );

    expect(noTransport.errors).toContain("至少填写 1 段往返或城际交通");
    expect(oneWaySingleCity.errors).toContain("必须填写到达、返程和必要的城市间交通时间");
    expect(roundTripSingleCity.errors).not.toContain("必须填写到达、返程和必要的城市间交通时间");
    expect(insufficientIntercity.errors).toContain("必须填写到达、返程和必要的城市间交通时间");
    expect(enoughTransport.errors).not.toContain("必须填写到达、返程和必要的城市间交通时间");
  });

  it("requires dates on each city segment", () => {
    const result = validateTripDraft(
      createInput({
        citySegments: [createCitySegment({ startDate: "", endDate: "" })]
      })
    );

    expect(result.validDraft).toBe(false);
    expect(result.canGenerate).toBe(false);
    expect(result.errors).toContain("每个城市段日期必填");
  });

  it("uses the agreed transport buffer text", () => {
    expect(createDefaultTransportBuffer("flight")).toContain("提前 2 小时");
    expect(createDefaultTransportBuffer("highSpeedRail")).toContain("提前 1 小时");
  });
  it("suggests an accommodation area from candidate place coordinates without inventing hotels", () => {
    const city = createCitySegment({
      placeCandidates: [
        {
          ...createCitySegment().placeCandidates[0]!,
          id: "place-panda",
          name: "Panda Base",
          location: { latitude: 30.73, longitude: 104.14 }
        },
        {
          ...createCitySegment().placeCandidates[0]!,
          id: "place-wuhou",
          name: "Wuhou Shrine",
          location: { latitude: 30.64, longitude: 104.05 }
        }
      ]
    });

    const suggestion = suggestAccommodationArea(city);

    expect(suggestion?.text).toContain("Panda Base");
    expect(suggestion?.text).toContain("Wuhou Shrine");
    expect(suggestion?.text).toContain("不是酒店预订结果");
    expect(suggestion?.averageDistanceKm).toBeGreaterThan(0);
  });

  it("does not suggest an accommodation area without place coordinates", () => {
    const city = createCitySegment({
      placeCandidates: [
        {
          ...createCitySegment().placeCandidates[0]!,
          location: undefined
        }
      ]
    });

    expect(suggestAccommodationArea(city)).toBeUndefined();
  });
});

function createInput(overrides: Partial<Parameters<typeof validateTripDraft>[0]> = {}) {
  return {
    ownerId: "user-demo",
    startDate: "2026-08-01",
    endDate: "2026-08-04",
    pace: "leisure" as const,
    selectedMembers: [SAMPLE_MEMBERS[0]!, SAMPLE_MEMBERS[2]!],
    citySegments: [createCitySegment()],
    transportSegments: [createTransportSegment("transport-arrive"), createTransportSegment("transport-return")],
    ...overrides
  };
}

function createCitySegment(overrides: Partial<CitySegment> = {}): CitySegment {
  return {
    id: "city-chengdu",
    tripId: "draft",
    cityName: "Chengdu",
    startDate: "2026-08-01",
    endDate: "2026-08-04",
    dailyMealBudget: 600,
    placeCandidates: [
      {
        id: "place-panda",
        citySegmentId: "city-chengdu",
        name: "Panda Base",
        priority: "must",
        location: { latitude: 30.73, longitude: 104.14 },
        openingHours: "07:30-18:00",
        estimatedDurationMinutes: 180,
        source: "custom",
        confirmationStatus: "confirmed"
      }
    ],
    restaurantCandidates: [],
    ...overrides
  };
}

function createTransportSegment(id: string): TransportSegment {
  return {
    id,
    tripId: "draft",
    type: "flight",
    from: "Shanghai",
    to: "Chengdu",
    departureAt: "2026-08-01T08:00:00+08:00",
    arrivalAt: "2026-08-01T11:00:00+08:00",
    bufferRule: createDefaultTransportBuffer("flight")
  };
}
