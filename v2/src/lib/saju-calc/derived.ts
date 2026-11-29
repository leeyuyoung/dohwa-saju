import {
  EARTHLY_BRANCHES,
  EARTHLY_BRANCHES_HANJA,
  HEAVENLY_STEMS,
  HEAVENLY_STEMS_HANJA,
  calculateFourPillars,
  getBranchTenGod,
  getSolarTerm,
  getTenGod,
  type EarthlyBranch,
  type HeavenlyStem,
  type TenGod,
} from "manseryeok";
import {
  DIRECTIONAL_HARMONIES,
  ELEMENT_KOREAN,
  THREE_HARMONIES,
  branchHanja,
  stemHanja,
  type FiveElementKey,
} from "@/lib/saju/tables";
import { activatesKoOf, activatesTextKoOf, rateDaewoon, ratingKoOf } from "./enrich";
import {
  buildLuckRelations,
  type LuckRelationScope,
  type RelationPillar,
} from "./relations";
import type {
  DaewoonRating,
  GanjiKoMap,
  LiuqinBlock,
  LiuqinMap,
  LuckRelations,
  PalaceMap,
  SeunItem,
  SpecialPattern,
  TenGodCounts,
  WolunItem,
} from "./types";

type YongPack = { yongsin: string; huisin: string; gisin: string };

const POS_STEM: Record<RelationPillar["position"], string> = {
  year: "년간",
  month: "월간",
  day: "일간",
  hour: "시간",
};

const POS_BRANCH: Record<RelationPillar["position"], string> = {
  year: "년지",
  month: "월지",
  day: "일지",
  hour: "시지",
};

/** 한자↔한글 간지 읽기 표 */
export function buildGanjiKo(): GanjiKoMap {
  const stems: Record<string, string> = {};
  const branches: Record<string, string> = {};
  for (let i = 0; i < HEAVENLY_STEMS.length; i++) {
    stems[HEAVENLY_STEMS_HANJA[i]!] = HEAVENLY_STEMS[i]!;
  }
  for (let i = 0; i < EARTHLY_BRANCHES.length; i++) {
    branches[EARTHLY_BRANCHES_HANJA[i]!] = EARTHLY_BRANCHES[i]!;
  }
  return { stems, branches };
}

function kstYmd(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function kstDateTime(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

function parseGanjiHanja(ganji: string): { stem: HeavenlyStem; branch: EarthlyBranch } {
  const si = HEAVENLY_STEMS_HANJA.indexOf(ganji[0] as (typeof HEAVENLY_STEMS_HANJA)[number]);
  const bi = EARTHLY_BRANCHES_HANJA.indexOf(ganji[1] as (typeof EARTHLY_BRANCHES_HANJA)[number]);
  if (si < 0 || bi < 0) throw new Error(`invalid ganji: ${ganji}`);
  return { stem: HEAVENLY_STEMS[si]!, branch: EARTHLY_BRANCHES[bi]! };
}

/** 운(세운·월운·대운) 간지 vs 원국 합충형파해 (+ text_ko list) */
export function relationsAgainstNatal(
  natal: RelationPillar[],
  stem: HeavenlyStem,
  branch: EarthlyBranch,
  scope: LuckRelationScope = "year",
): LuckRelations {
  return buildLuckRelations(natal, stem, branch, scope);
}

export function buildPalaces(args: {
  dayMaster: HeavenlyStem;
  pillars: { year: string; month: string; day: string; hour: string | null };
  natal: RelationPillar[];
  noHour: boolean;
}): PalaceMap {
  const { dayMaster, pillars, natal, noHour } = args;
  const byPos = Object.fromEntries(natal.map((p) => [p.position, p])) as Record<
    string,
    RelationPillar
  >;

  const pillarGods = (pos: "year" | "month" | "hour") => {
    const p = byPos[pos]!;
    return {
      ganji: pillars[pos] as string,
      stem_ten_god: getTenGod(dayMaster, p.stem),
      branch_ten_god: getBranchTenGod(dayMaster, p.branch),
    };
  };

  const day = byPos.day!;
  const result: PalaceMap = {
    year: {
      role: "조상·초년·바깥 환경",
      ...pillarGods("year"),
    },
    month: {
      role: "부모·형제·사회 활동",
      ...pillarGods("month"),
    },
    spouse: {
      role: "배우자궁",
      ganji: pillars.day.slice(1),
      ten_god: getBranchTenGod(dayMaster, day.branch),
    },
    hour: noHour
      ? { role: "자녀·말년", ganji: null, stem_ten_god: null, branch_ten_god: null }
      : {
          role: "자녀·말년",
          ...pillarGods("hour"),
        },
  };
  return result;
}

function emptyLiuqin(gods: string[]): LiuqinBlock {
  return { gods, positions: [], count: 0, status: "부재" };
}

export function buildLiuqin(
  gender: "male" | "female",
  natal: RelationPillar[],
  dayMaster: HeavenlyStem,
): LiuqinMap {
  const spouseGods =
    gender === "female" ? (["정관", "편관"] as TenGod[]) : (["정재", "편재"] as TenGod[]);
  const childGods =
    gender === "female" ? (["식신", "상관"] as TenGod[]) : (["정관", "편관"] as TenGod[]);
  const fatherGods = ["편재"] as TenGod[];
  const motherGods = ["정인"] as TenGod[];

  const hitsFor = (gods: TenGod[]): LiuqinBlock => {
    const positions: string[] = [];
    for (const p of natal) {
      if (p.position !== "day") {
        const stemGod = getTenGod(dayMaster, p.stem);
        if (gods.includes(stemGod)) {
          positions.push(`${POS_STEM[p.position]} ${stemHanja(p.stem)} ${stemGod}`);
        }
      }
      const branchGod = getBranchTenGod(dayMaster, p.branch);
      if (gods.includes(branchGod)) {
        positions.push(`${POS_BRANCH[p.position]} ${branchHanja(p.branch)} ${branchGod}`);
      }
    }
    if (positions.length === 0) return emptyLiuqin(gods);
    return { gods, positions, count: positions.length };
  };

  return {
    배우자성: hitsFor(spouseGods),
    자녀성: hitsFor(childGods),
    부성: hitsFor(fatherGods),
    모성: hitsFor(motherGods),
  };
}

function elementLabel(el: FiveElementKey | undefined): string {
  return el ? ELEMENT_KOREAN[el] : "";
}

export function buildSpecialPatterns(
  natal: RelationPillar[],
  counts: TenGodCounts,
): SpecialPattern[] {
  const out: SpecialPattern[] = [];
  const branches = natal.map((p) => p.branch);
  const dayMaster = natal.find((p) => p.position === "day")!.stem;

  const locate = (god: TenGod): string[] => {
    const hits: string[] = [];
    for (const p of natal) {
      if (p.position !== "day") {
        if (getTenGod(dayMaster, p.stem) === god) {
          hits.push(`${POS_STEM[p.position]} ${stemHanja(p.stem)}`);
        }
      }
      if (getBranchTenGod(dayMaster, p.branch) === god) {
        hits.push(`${POS_BRANCH[p.position]} ${branchHanja(p.branch)}`);
      }
    }
    return hits;
  };

  if (counts.정관 > 0 && counts.편관 > 0) {
    out.push({
      name: "관살혼잡",
      basis: `정관(${locate("정관").join("·")})·편관(${locate("편관").join("·")})`,
    });
  }
  if (counts.상관 > 0 && (counts.정관 > 0 || counts.편관 > 0)) {
    const guan = [...locate("정관"), ...locate("편관")];
    out.push({
      name: "상관견관",
      basis: `상관(${locate("상관").join("·")})·관(${guan.join("·")})`,
    });
  }
  if (counts.정재 === 0 && counts.편재 === 0) {
    out.push({ name: "무재", basis: "정재·편재 부재" });
  }
  if (counts.식신 === 0) {
    out.push({ name: "식신 부재", basis: "식신 없음" });
  }

  for (const harmony of THREE_HARMONIES) {
    const distinct = new Set(branches.filter((b) => harmony.members.includes(b)));
    if (distinct.size === 3) {
      const hanja = harmony.members.map((b) => branchHanja(b)).join("");
      out.push({
        name: "삼합",
        basis: `${hanja} ${elementLabel(harmony.element)} 삼합`,
      });
    }
  }

  for (const harmony of DIRECTIONAL_HARMONIES) {
    const distinct = new Set(branches.filter((b) => harmony.members.includes(b)));
    if (distinct.size === 3) {
      const hanja = harmony.members.map((b) => branchHanja(b)).join("");
      out.push({
        name: "방합",
        basis: `${hanja} ${elementLabel(harmony.element)} 방합`,
      });
    }
  }

  return out;
}

function ratedLuck(
  dayMaster: HeavenlyStem,
  stem: HeavenlyStem,
  branch: EarthlyBranch,
  natal: RelationPillar[],
  yong: YongPack,
  scope: LuckRelationScope,
  gender: "male" | "female",
): {
  ten_god_stem: string;
  ten_god_branch: string;
  relations: LuckRelations;
  rating: DaewoonRating;
  rating_ko: string;
  rating_basis: string;
  activates_ko: string[];
  activates_text_ko: string[];
} {
  const rated = rateDaewoon(stem, branch, yong);
  const activates_ko = activatesKoOf(dayMaster, stem, branch, gender);
  return {
    ten_god_stem: getTenGod(dayMaster, stem),
    ten_god_branch: getBranchTenGod(dayMaster, branch),
    relations: relationsAgainstNatal(natal, stem, branch, scope),
    rating: rated.rating,
    rating_ko: rated.rating_ko ?? ratingKoOf(rated.rating),
    rating_basis: rated.rating_basis,
    activates_ko,
    activates_text_ko: activatesTextKoOf(activates_ko),
  };
}

/** 2027~2036 세운 */
export function buildSeun10y(
  dayMaster: HeavenlyStem,
  natal: RelationPillar[],
  yong: YongPack,
  gender: "male" | "female",
  startYear = 2027,
): SeunItem[] {
  return Array.from({ length: 10 }, (_, i) => {
    const year = startYear + i;
    const stem = HEAVENLY_STEMS[(((year - 4) % 10) + 10) % 10]!;
    const branch = EARTHLY_BRANCHES[(((year - 4) % 12) + 12) % 12]!;
    const ganji = `${stemHanja(stem)}${branchHanja(branch)}`;
    const luck = ratedLuck(dayMaster, stem, branch, natal, yong, "year", gender);
    return { year, ganji, ...luck };
  });
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function ganjiKoOf(ganjiHanja: string): string {
  const { stem, branch } = parseGanjiHanja(ganjiHanja);
  return `${stem}${branch}`;
}

/** 본문 첫 문장용 — 1월은 "밤 소한", 나머지는 "이 달은 M월 D일 절기부터 …" */
export function wolunOpeningSentence(item: {
  month: number;
  solar_start: string;
  solar_term: string;
  month_ko: string;
  solar_hour?: number;
}): string {
  const [, mm, dd] = item.solar_start.split("-").map((x) => Number(x));
  if (item.month === 1) {
    return `${mm}월 ${dd}일 밤 ${item.solar_term}부터 ${item.month_ko}이 시작됩니다.`;
  }
  return `이 달은 ${mm}월 ${dd}일 ${item.solar_term}부터 ${item.month_ko}이 시작됩니다.`;
}

/**
 * 양력 날짜(KST YYYY-MM-DD)가 속한 wolun_2027 항목.
 * 절입일 당일부터 해당 월운.
 */
export function wolunAtDate(
  list: WolunItem[],
  ymd: string,
): WolunItem | null {
  if (list.length === 0) return null;
  let current: WolunItem | null = null;
  for (const w of list) {
    if (w.solar_start <= ymd) current = w;
  }
  return current;
}

/**
 * 2027년 양력 1~12월 월운.
 * 각 항목 = 그 양력 월에 절입이 있는 절기월 (1월 소한=신축 … 12월 대설=임자).
 * 2028 소한(계축)은 포함하지 않는다.
 */
export function buildWolun2027(
  dayMaster: HeavenlyStem,
  natal: RelationPillar[],
  yong: YongPack,
  gender: "male" | "female",
): WolunItem[] {
  // 절(節): 축=소한0, 인=입춘2 … 자=대설22 (모두 2027)
  const termIndexes = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

  return termIndexes.map((termIndex, i) => {
    const term = getSolarTerm(2027, termIndex);
    const termDate = term.date instanceof Date ? term.date : new Date(term.date);
    const kst = kstDateTime(termDate);
    const solar_start = `${kst.year}-${pad2(kst.month)}-${pad2(kst.day)}`;
    const solar_start_hm = `${pad2(kst.hour)}:${pad2(kst.minute)}`;
    // 절입 직후(30분) KST 시각으로 월주 확정 — 오후·야간 절입 시 정오 판정 오류 방지
    const after = new Date(termDate.getTime() + 30 * 60 * 1000);
    const dt = kstDateTime(after);
    const m = calculateFourPillars({
      year: dt.year,
      month: dt.month,
      day: dt.day,
      hour: dt.hour,
      minute: dt.minute,
      isLunar: false,
      dayBoundary: "midnight",
      gender,
    });
    const ganji = m.monthHanja;
    const ganji_ko = ganjiKoOf(ganji);
    const month_ko = `${ganji_ko}월`;
    const solar_term = String(term.name ?? "");
    const { stem, branch } = parseGanjiHanja(ganji);
    const luck = ratedLuck(dayMaster, stem, branch, natal, yong, "month", gender);
    return {
      month: i + 1,
      solar_start,
      solar_start_hm,
      solar_term,
      ganji,
      ganji_ko,
      month_ko,
      opening: wolunOpeningSentence({
        month: i + 1,
        solar_start,
        solar_term,
        month_ko,
        solar_hour: kst.hour,
      }),
      ten_god_stem: luck.ten_god_stem,
      ten_god_branch: luck.ten_god_branch,
      relations: luck.relations,
      rating: luck.rating,
      rating_ko: luck.rating_ko,
      rating_basis: luck.rating_basis,
      activates_ko: luck.activates_ko,
      activates_text_ko: luck.activates_text_ko,
    };
  });
}
