import {
  DEFAULT_LONGITUDE,
  calculateFourPillars,
  getTenGod,
  lunarToSolar,
  isValidSolarDate,
  type DayBoundary,
  type EarthlyBranch,
  type HeavenlyStem,
} from "manseryeok";
import { twelveStage, stemHanja, branchHanja } from "@/lib/saju/tables";
import {
  calcGyeokguk,
  calcStrength,
  calcYongsin,
  formatStrengthDebug,
  scoreElements,
} from "./analysis";
import {
  buildGanjiKo,
  buildLiuqin,
  buildPalaces,
  buildSeun10y,
  buildSpecialPatterns,
  buildWolun2027,
} from "./derived";
import { activatesKoOf, activatesTextKoOf, countTenGods, rateDaewoon } from "./enrich";
import { buildRelations } from "./relations";
import { collectSinsal } from "./sinsal";
import type { SajuCalcInput, SajuCalcResult, TenGodEntry } from "./types";

const UNKNOWN_HOUR = 12;
const UNKNOWN_MINUTE = 0;
const SEOUL_LONGITUDE = 126.978;

/** 만 나이 (생일 미도래 시 -1) */
export function westernAgeOn(
  birthYear: number,
  birthMonth: number,
  birthDay: number,
  asOf: Date,
): number {
  let age = asOf.getFullYear() - birthYear;
  if (
    asOf.getMonth() + 1 < birthMonth ||
    (asOf.getMonth() + 1 === birthMonth && asOf.getDate() < birthDay)
  ) {
    age -= 1;
  }
  return Math.max(0, age);
}

function asOfDate(input: SajuCalcInput): Date {
  if (!input.asOf) return new Date();
  if (input.asOf instanceof Date) return input.asOf;
  const d = new Date(input.asOf.includes("T") ? input.asOf : `${input.asOf}T12:00:00`);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function asOfIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * dayBoundary 매핑 (진태양시 보정 후 23:00~23:59 기준):
 * - joja(조자시) → manseryeok 'jasi' — 일주·시주 천간 모두 다음날 일간
 * - yaja(야자시) → manseryeok 'splitJasi' — 일주는 당일, 시주 천간만 다음날 일간
 *
 * 두 관법 모두 시주 천간은 다음날 일간 기준이다.
 * 보정으로 날짜가 밀려 전날 23시대가 된 경우도 apparent 시각 기준으로 동일하게 적용된다.
 */
function mapDayBoundary(input?: SajuCalcInput["dayBoundary"]): DayBoundary {
  return input === "yaja" ? "splitJasi" : "jasi";
}

function resolveSolar(input: SajuCalcInput): { year: number; month: number; day: number } {
  if (input.calendarType === "lunar") {
    return lunarToSolar(input.year, input.month, input.day, input.isLeapMonth ?? false);
  }
  if (!isValidSolarDate(input.year, input.month, input.day)) {
    throw new RangeError(`Invalid solar date: ${input.year}-${input.month}-${input.day}`);
  }
  return { year: input.year, month: input.month, day: input.day };
}

/**
 * 순수 코드(무 LLM) 사주 계산.
 *
 * ## 시각 보정 파이프라인
 * 1. 벽시계 → UTC 절대 순간: 한국 과거 표준시·서머타임(`applyHistoricalDst`) 반영.
 * 2. 지방 진태양시(apparent): 출생지 경도 보정. 균시차는 `useEquationOfTime`(기본 false).
 *
 * ## 절입 비교 기준 (연주·월주)
 * 절기(입춘·경칩 등 **절**)의 절입 시각은 천문 절대 순간이다.
 * manseryeok은 **보정으로 얻은 UTC 절대 순간(`instantUTCms`)** 과 절입 UTC를 비교한다.
 * 즉 연주/월주는 “벽시계 그대로”가 아니라 **표준시·DST·(옵션)균시차·경도가 반영된 순간**
 * 기준으로 바뀐다. 일주/시주는 같은 파이프라인의 **지방 진태양시(`apparentMs`)** 기준.
 *
 * @see ./README.md
 */
export function calculateSajuCalc(input: SajuCalcInput): SajuCalcResult {
  const noHour = input.hour === null || input.minute === null;
  const hour = noHour ? UNKNOWN_HOUR : input.hour!;
  const minute = noHour ? UNKNOWN_MINUTE : input.minute!;
  const solar = resolveSolar(input);
  const dayBoundary = mapDayBoundary(input.dayBoundary);
  const longitude = input.longitude ?? DEFAULT_LONGITUDE ?? SEOUL_LONGITUDE;
  const useEquationOfTime = input.useEquationOfTime ?? false;

  const detail = calculateFourPillars({
    year: solar.year,
    month: solar.month,
    day: solar.day,
    hour,
    minute,
    isLunar: false,
    gender: input.gender,
    dayBoundary,
    trueSolarTime: {
      longitude,
      applyEquationOfTime: useEquationOfTime,
      applyHistoricalDst: true,
    },
  });

  const positions = (["year", "month", "day", "hour"] as const).filter((p) => !(noHour && p === "hour"));

  const pillarsHanja = {
    year: detail.yearHanja,
    month: detail.monthHanja,
    day: detail.dayHanja,
    hour: noHour ? null : detail.hourHanja,
  };

  const dayMaster = detail.day.heavenlyStem;
  const dayMasterHanja = stemHanja(dayMaster);

  const relationPillars = positions.map((position) => ({
    position,
    stem: detail[position].heavenlyStem as HeavenlyStem,
    branch: detail[position].earthlyBranch as EarthlyBranch,
  }));

  const stems = relationPillars.map((p) => p.stem);
  const branches = relationPillars.map((p) => p.branch);
  const elements = scoreElements(stems, branches);

  const strength = calcStrength(relationPillars, dayMaster, { hasHour: !noHour });
  const gyeokguk = calcGyeokguk(dayMaster, detail.month.earthlyBranch);
  const yongsin = calcYongsin(dayMaster, strength.level, elements);
  const { ten_god_counts, missing_ten_gods } = countTenGods(dayMaster, relationPillars);

  const ten_gods: TenGodEntry[] = [];
  for (const position of positions) {
    const chart = detail.tenGods[position];
    ten_gods.push({
      position,
      stemOrBranch: "stem",
      name: position === "day" ? "일간" : String(chart.stem),
    });
    ten_gods.push({
      position,
      stemOrBranch: "branch",
      name: String(chart.branch),
    });
  }

  const twelve_stages: Partial<Record<"year" | "month" | "day" | "hour", string>> = {};
  for (const position of positions) {
    twelve_stages[position] = twelveStage(dayMaster, detail[position].earthlyBranch);
  }

  const branchMap: Partial<Record<"year" | "month" | "day" | "hour", EarthlyBranch>> = {};
  for (const position of positions) {
    branchMap[position] = detail[position].earthlyBranch;
  }

  const luck = detail.luckPillars;
  if (!luck) throw new Error("luck pillars missing (gender required)");

  const yongPack = {
    yongsin: yongsin.yongsin,
    huisin: yongsin.huisin,
    gisin: yongsin.gisin,
  };

  const daewoonList = luck.pillars.slice(0, 10).map((lp, index) => {
    const start = luck.startAge + index * 10;
    const end = start + 9;
    const stem = lp.pillar.heavenlyStem;
    const branch = lp.pillar.earthlyBranch;
    const ganji = `${stemHanja(stem)}${branchHanja(branch)}`;
    const rated = rateDaewoon(stem, branch, yongPack);
    const activates_ko = activatesKoOf(dayMaster, stem, branch, input.gender);
    return {
      age: `${start}~${end}`,
      ganji,
      ten_god: getTenGod(dayMaster, stem),
      rating: rated.rating,
      rating_ko: rated.rating_ko,
      rating_why_ko: rated.rating_why_ko,
      rating_basis: rated.rating_basis,
      activates_ko,
      activates_text_ko: activatesTextKoOf(activates_ko),
    };
  });

  const seun_10y = buildSeun10y(dayMaster, relationPillars, yongPack, input.gender, 2027);
  const wolun_2027 = buildWolun2027(dayMaster, relationPillars, yongPack, input.gender);
  const asOf = asOfDate(input);
  const current_age = westernAgeOn(input.year, input.month, input.day, asOf);

  const result: SajuCalcResult = {
    pillars: pillarsHanja,
    day_master: dayMasterHanja,
    elements,
    strength: {
      level: strength.level,
      score: strength.allyScore,
      basis: strength.basis,
    },
    gyeokguk: { name: gyeokguk.name, basis: gyeokguk.basis },
    yongsin: {
      yongsin: yongsin.yongsin,
      huisin: yongsin.huisin,
      gisin: yongsin.gisin,
      basis: yongsin.basis,
    },
    ten_gods,
    ten_god_counts,
    missing_ten_gods,
    twelve_stages,
    relations: buildRelations(relationPillars),
    sinsal: collectSinsal(dayMaster, branchMap),
    palaces: buildPalaces({
      dayMaster,
      pillars: pillarsHanja,
      natal: relationPillars,
      noHour,
    }),
    liuqin: buildLiuqin(input.gender, relationPillars, dayMaster),
    special_patterns: buildSpecialPatterns(relationPillars, ten_god_counts),
    daewoon: {
      direction: luck.forward ? "순행" : "역행",
      start_age: luck.startAge,
      age_basis: "대운수",
      list: daewoonList,
    },
    seun_10y,
    wolun_2027,
    current_age,
    current_age_basis: "만 나이",
    as_of: asOfIso(asOf),
    ganji_ko: buildGanjiKo(),
    flags: { no_hour: noHour },
  };

  if (input.debug) {
    const strengthLog = formatStrengthDebug(strength.debug);
    const gyeokLog = `[격국] ${gyeokguk.basis} → ${gyeokguk.name}`;
    const yongLog = `[용신] ${yongsin.basis} · 희 ${yongsin.huisin} / 기 ${yongsin.gisin}`;
    result.debug = { strength: strengthLog, gyeokguk: gyeokLog, yongsin: yongLog };
    console.debug(strengthLog);
    console.debug(gyeokLog);
    console.debug(yongLog);
  }

  return result;
}
