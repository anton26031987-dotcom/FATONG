import { addMinutes } from "@/domain/planning/timeWindows";
import type { FamilyMember, RerouteGroup, RerouteGroupPlan, Trip } from "@/domain/types";

export interface GroupSafetyResult {
  valid: boolean;
  errors: string[];
}

export function validateGroupSafety(groups: RerouteGroup[], members: FamilyMember[]): GroupSafetyResult {
  const memberById = new Map(members.map((member) => [member.id, member]));
  const adultCount = members.filter((member) => member.isAdult).length;
  const hasChild = members.some((member) => !member.isAdult);
  const errors: string[] = [];

  for (const group of groups) {
    const groupMembers = group.memberIds.map((memberId) => memberById.get(memberId)).filter((member): member is FamilyMember => Boolean(member));
    const hasAdult = groupMembers.some((member) => member.isAdult);
    const hasGroupChild = groupMembers.some((member) => !member.isAdult);
    if (hasGroupChild && !hasAdult) {
      errors.push(`${group.name} 包含儿童但没有成年人陪同`);
    }
  }

  if (adultCount <= 1 && hasChild && groups.length > 1) {
    errors.push("只有一名成年人时禁止拆分儿童与成年人");
  }

  return { valid: errors.length === 0, errors };
}

export function buildSafeFatigueGroupPlan(params: {
  trip: Trip;
  fatigueMemberId: string;
  anchorTime: string;
}): RerouteGroupPlan | undefined {
  const fatigueMember = params.trip.members.find((member) => member.id === params.fatigueMemberId);
  if (!fatigueMember) return undefined;

  const adultCount = params.trip.members.filter((member) => member.isAdult).length;
  const hasChild = params.trip.members.some((member) => !member.isAdult);
  if (adultCount <= 1 && hasChild) return undefined;

  const meetingPoint = getMeetingPoint(params.trip);
  const meetingTime = addMinutes(params.anchorTime, 120);
  const restGroupMemberIds = getRestGroupMemberIds(params.trip.members, fatigueMember);
  const playGroupMemberIds = params.trip.members.map((member) => member.id).filter((memberId) => !restGroupMemberIds.includes(memberId));
  if (playGroupMemberIds.length === 0) return undefined;

  const groups: RerouteGroup[] = [
    {
      id: "group-rest",
      name: "休息组",
      memberIds: restGroupMemberIds,
      routeSummary: `前往${meetingPoint}休息，减少体力消耗`,
      meetingPoint,
      meetingTime,
      arrivalStatus: "pending"
    },
    {
      id: "group-play",
      name: "继续游玩组",
      memberIds: playGroupMemberIds,
      routeSummary: "继续执行低风险项目，到会合时间返回",
      meetingPoint,
      meetingTime,
      arrivalStatus: "pending"
    }
  ];

  const safety = validateGroupSafety(groups, params.trip.members);
  if (!safety.valid) return undefined;
  return {
    groups,
    meetingPoint,
    meetingTime,
    ownerConfirmed: false,
    reminderAt: addMinutes(meetingTime, 15)
  };
}

function getRestGroupMemberIds(members: FamilyMember[], fatigueMember: FamilyMember): string[] {
  if (fatigueMember.isAdult) return [fatigueMember.id];
  const guardian = members.find((member) => member.isAdult);
  return guardian ? [fatigueMember.id, guardian.id] : [fatigueMember.id];
}

function getMeetingPoint(trip: Trip): string {
  const city = trip.citySegments[0];
  return city?.hotelName ?? city?.hotelAddress ?? "酒店大堂";
}
