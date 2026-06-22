import { beforeEach, describe, expect, it } from "vitest";
import { SAMPLE_TRIP } from "@/domain/fixtures";
import { createMemoryStorage, LocalRepository } from "@/services/storage/localRepository";
import { useTripStore } from "@/store/tripStore";
import type { PreferenceInsight } from "@/domain/types";

describe("personalization privacy controls", () => {
  beforeEach(() => {
    useTripStore.setState({
      repository: new LocalRepository(createMemoryStorage()),
      trips: [],
      members: [],
      snapshots: [],
      preferenceInsights: [],
      reroutePlans: [],
      notifications: [],
      offlineCaches: [],
      feedback: []
    });
  });

  it("does not persist preference insights while personalization is off", async () => {
    const repository = new LocalRepository(createMemoryStorage());
    const trip = { ...SAMPLE_TRIP, id: "trip-privacy-off", personalizationEnabled: false };
    const insight: PreferenceInsight = {
      id: "pref-privacy-off",
      tripId: trip.id,
      labels: ["leisure-first"],
      evidence: ["personalization-off-should-not-write"],
      status: "confirmed",
      expiresAt: "2027-06-16T00:00:00+08:00"
    };
    await repository.saveTrip(trip);
    useTripStore.setState({ repository, trips: [trip], preferenceInsights: [] });

    await useTripStore.getState().savePreferenceInsight(insight);

    expect(useTripStore.getState().preferenceInsights).toHaveLength(0);
    await expect(repository.listPreferenceInsights(trip.id)).resolves.toHaveLength(0);
  });
});
