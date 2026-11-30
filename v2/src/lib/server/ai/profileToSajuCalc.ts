import "server-only";

import { calculateSajuCalc, type SajuCalcResult } from "@/lib/saju-calc";
import type { SajuProfile } from "@/lib/saju";
import type { UserInfo } from "@/lib/saju-report";
import {
  normalizePremiumRelationshipStatus,
  relationshipLabel,
  type RelationshipStatus,
} from "@/lib/validation/analysisInput";

/** 결제 분석 프로필 → 종합사주 생성기용 saju-calc JSON. */
export function sajuCalcFromProfile(profile: SajuProfile): SajuCalcResult {
  const { solarDate, birthTime, gender } = profile.calculation;
  return calculateSajuCalc({
    gender,
    calendarType: "solar",
    year: solarDate.year,
    month: solarDate.month,
    day: solarDate.day,
    hour: birthTime?.hour ?? null,
    minute: birthTime?.minute ?? null,
    longitude: 126.978,
    dayBoundary: "joja",
  });
}

export function userInfoFromRecord(record: {
  profile: SajuProfile;
  concern: string | null;
  relationshipStatus?: string | null;
}): UserInfo {
  const { solarDate, birthTime, gender } = record.profile.calculation;
  const pad = (n: number) => String(n).padStart(2, "0");
  const birth = birthTime
    ? `${solarDate.year}-${pad(solarDate.month)}-${pad(solarDate.day)} ${pad(birthTime.hour)}:${pad(birthTime.minute)}`
    : `${solarDate.year}-${pad(solarDate.month)}-${pad(solarDate.day)}`;
  const status = normalizePremiumRelationshipStatus(record.relationshipStatus?.trim());
  return {
    gender: gender === "female" ? "여" : "남",
    birth,
    age: String(record.profile.age),
    concern: record.concern?.trim() || undefined,
    relationshipStatus: status,
    relationshipLabel: status ? relationshipLabel(status as RelationshipStatus) : undefined,
  };
}
