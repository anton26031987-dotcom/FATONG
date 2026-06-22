import { z } from "zod";

export const staminaRulesSchema = z
  .object({
    continuousHoursLimit: z.number().positive(),
    restMinutesMin: z.number().int().min(0),
    restMinutesMax: z.number().int().min(0),
    afterRestHoursLimit: z.number().positive(),
    dailyHoursLimit: z.number().positive()
  })
  .refine((value) => value.restMinutesMax >= value.restMinutesMin, {
    message: "休息最长时间不能小于最短时间",
    path: ["restMinutesMax"]
  });

export const userAccountSchema = z.object({
  id: z.string().min(1),
  wechatOpenId: z.string().min(1),
  status: z.enum(["active", "deletionRequested", "deleted"]),
  deletionRequestedAt: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1)
});

export const familyMemberSchema = z
  .object({
    id: z.string().min(1),
    ownerId: z.string().min(1),
    name: z.string().min(1).max(30),
    relationship: z.string().min(1).max(20),
    age: z.number().int().min(0).max(120),
    birthDate: z.string().optional(),
    isAdult: z.boolean(),
    guardianRelation: z.string().optional(),
    staminaRules: staminaRulesSchema,
    allergies: z.array(z.string()),
    dietaryRestrictions: z.array(z.string()),
    cuisinePreferences: z.array(z.string()),
    spiceLevel: z.enum(["none", "mild", "medium", "hot"]).optional(),
    dislikedFoods: z.array(z.string()),
    dislikedCuisines: z.array(z.string())
  })
  .refine((value) => value.isAdult === (value.age >= 18), {
    message: "成年人状态必须与年龄一致",
    path: ["isAdult"]
  })
  .refine((value) => value.isAdult || Boolean(value.guardianRelation), {
    message: "未成年人必须设置监护关系",
    path: ["guardianRelation"]
  });

export const placeCandidateSchema = z.object({
  id: z.string().min(1),
  citySegmentId: z.string().min(1),
  name: z.string().min(1),
  priority: z.enum(["must", "want", "optional"]),
  address: z.string().optional(),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180)
    })
    .optional(),
  openingHours: z.string().optional(),
  estimatedDurationMinutes: z.number().int().positive().optional(),
  source: z.enum(["system", "custom", "external"]),
  confirmationStatus: z.enum(["confirmed", "needsConfirmation"])
});

export const restaurantCandidateSchema = z.object({
  id: z.string().min(1),
  citySegmentId: z.string().min(1),
  name: z.string().min(1),
  priority: z.enum(["mustEat", "wantEat", "optionalEat"]),
  cuisine: z.string().optional(),
  dishes: z.array(z.string()).optional(),
  dishOptions: z
    .array(
      z.object({
        name: z.string().min(1),
        spiceLevel: z.enum(["none", "mild", "medium", "hot"]),
        childFriendly: z.boolean()
      })
    )
    .optional(),
  environmentType: z.enum(["restaurant", "bar", "nightclub", "streetSnack"]).optional(),
  rating: z.number().min(0).max(5).optional(),
  childFriendlyStatus: z.enum(["confirmed", "needsConfirmation", "notFriendly"]),
  waitTime: z.number().int().min(0).optional(),
  budgetImpact: z.number().nonnegative().optional()
});

export const transportSegmentSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  type: z.enum(["flight", "highSpeedRail", "other"]),
  from: z.string().min(1),
  to: z.string().min(1),
  departureAt: z.string().min(1),
  arrivalAt: z.string().min(1),
  bufferRule: z.string().min(1)
});

export const itineraryItemSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  date: z.string().min(1),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  type: z.enum(["breakfast", "lunch", "dinner", "place", "rest", "transport", "snack"]),
  placeRef: z.string().optional(),
  restaurantRef: z.string().optional(),
  transport: z
    .object({
      mode: z.enum(["taxi", "transit", "walking", "none"]),
      durationMinutes: z.number().int().min(0),
      reason: z.string().optional()
    })
    .optional(),
  status: z.enum(["notStarted", "inProgress", "completed", "skipped"]),
  staminaLoad: z.number().int().min(0)
});

export const tripSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  title: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  status: z.enum(["draft", "planned", "active", "archived", "deleted"]),
  pace: z.enum(["leisure", "balanced", "compact"]),
  defaultMealBudget: z.number().nonnegative().optional(),
  personalizationEnabled: z.boolean(),
  members: z.array(familyMemberSchema).min(1).max(10),
  citySegments: z.array(
    z.object({
      id: z.string().min(1),
      tripId: z.string().min(1),
      cityName: z.string().min(1),
      startDate: z.string().min(1),
      endDate: z.string().min(1),
      hotelName: z.string().optional(),
      hotelAddress: z.string().optional(),
      dailyMealBudget: z.number().nonnegative().optional(),
      accommodationAreaSuggestion: z.string().optional(),
      placeCandidates: z.array(placeCandidateSchema).min(1).max(100),
      restaurantCandidates: z.array(restaurantCandidateSchema).max(50)
    })
  ),
  transportSegments: z.array(transportSegmentSchema),
  itineraryItems: z.array(itineraryItemSchema),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1)
});

export const tripMemberSnapshotSchema = z.object({
  tripId: z.string().min(1),
  sourceMemberId: z.string().min(1),
  snapshotData: familyMemberSchema
});

export const reroutePlanSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  triggerType: z.enum(["fatigue", "queueTooLong", "rain", "heat", "manual"]),
  fatigueMemberId: z.string().min(1).optional(),
  attemptDate: z.string().optional(),
  attemptedAt: z.string().optional(),
  countsTowardDailyLimit: z.boolean().optional(),
  oldItems: z.array(itineraryItemSchema),
  newItems: z.array(itineraryItemSchema),
  diff: z.object({
    removedItemIds: z.array(z.string()),
    addedItemIds: z.array(z.string())
  }),
  groupPlan: z
    .object({
      groups: z.array(
        z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          memberIds: z.array(z.string().min(1)),
          routeSummary: z.string().min(1),
          meetingPoint: z.string().min(1),
          meetingTime: z.string().min(1),
          arrivalStatus: z.enum(["pending", "arrived"])
        })
      ),
      meetingPoint: z.string().min(1),
      meetingTime: z.string().min(1),
      ownerConfirmed: z.boolean(),
      reminderAt: z.string().optional()
    })
    .optional(),
  warnings: z.array(z.string().min(1)).optional(),
  status: z.enum(["draft", "confirmed", "rejected"])
});

export const preferenceInsightSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  labels: z.array(z.string()),
  evidence: z.array(z.string()),
  status: z.enum(["pendingReview", "confirmed", "deleted"]),
  expiresAt: z.string().min(1)
});

export const notificationSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  type: z.enum(["rain", "heat", "offlineCache", "meetingDelay"]),
  scheduledAt: z.string().min(1),
  channel: z.enum(["subscribeMessage", "inApp"]),
  status: z.enum(["scheduled", "sent", "failed", "read"]),
  title: z.string().optional(),
  message: z.string().optional(),
  relatedItemId: z.string().optional(),
  actionUrl: z.string().optional()
});

export const offlineCacheSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  version: z.number().int().positive(),
  cachedAt: z.string().optional(),
  status: z.enum(["pending", "ready", "failed"]),
  snapshot: z
    .object({
      tripTitle: z.string().min(1),
      cachedAt: z.string().min(1),
      itineraryItems: z.array(itineraryItemSchema),
      places: z.array(placeCandidateSchema),
      restaurants: z.array(restaurantCandidateSchema),
      routeSummaries: z.array(
        z.object({
          fromItemId: z.string().min(1),
          toItemId: z.string().min(1),
          durationMinutes: z.number().int().min(0),
          distanceMeters: z.number().int().min(0),
          mode: z.enum(["taxi", "transit", "walking", "none"])
        })
      )
    })
    .optional()
});

export const feedbackSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  disputeCount: z.number().int().min(0).optional(),
  directAcceptRateSignal: z.boolean().optional(),
  rerouteFeedback: z.array(
    z.object({
      reroutePlanId: z.string().min(1),
      effective: z.boolean()
    })
  )
});
