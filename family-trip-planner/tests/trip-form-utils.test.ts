import { describe, expect, it } from "vitest";
import { parsePlaceLines, parseRestaurantLines } from "@/components/trip/trip-form-utils";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { createDraftFormStateFromTrip } from "@/pages/trips/create/tripCreateHelpers";

describe("trip form parsing", () => {
  it("keeps places pending when coordinates are blank", () => {
    const places = parsePlaceLines("Panda Base|must|07:30-18:00|180||", "city-chengdu");

    expect(places[0]?.location).toBeUndefined();
    expect(places[0]?.confirmationStatus).toBe("needsConfirmation");
  });

  it("parses place and restaurant priorities", () => {
    const places = parsePlaceLines("Panda Base|must|07:30-18:00|180|30.73|104.14", "city-chengdu");
    const restaurants = parseRestaurantLines("Huachizui|mustEat|Sichuan|4.6|300", "city-chengdu");

    expect(places[0]?.priority).toBe("must");
    expect(places[0]?.confirmationStatus).toBe("confirmed");
    expect(restaurants[0]?.priority).toBe("mustEat");
  });

  it("hydrates a saved draft back into editable form text", () => {
    const formState = createDraftFormStateFromTrip(SAMPLE_TRIP);
    const city = SAMPLE_TRIP.citySegments[0]!;
    const placeText = formState.placeTexts[city.id] ?? "";
    const restaurantText = formState.restaurantTexts[city.id] ?? "";

    expect(formState.title).toBe(SAMPLE_TRIP.title);
    expect(formState.selectedMemberIds).toEqual(SAMPLE_TRIP.members.map((member) => member.id));
    expect(placeText).toContain(`${city.placeCandidates[0]!.name}|${city.placeCandidates[0]!.priority}`);
    expect(restaurantText).toContain(`${city.restaurantCandidates[0]!.name}|${city.restaurantCandidates[0]!.priority}`);
    expect(parsePlaceLines(placeText, city.id)).toHaveLength(city.placeCandidates.length);
    expect(parseRestaurantLines(restaurantText, city.id)).toHaveLength(city.restaurantCandidates.length);
  });
});
