import {
  getBranchTenGod,
  getEarthlyBranchElement,
  getHeavenlyStemElement,
  getTenGod,
  type EarthlyBranch,
  type HeavenlyStem,
  type TenGod,
} from "manseryeok";
import { ELEMENT_KEY, ELEMENT_KOREAN } from "@/lib/saju/tables";
import type { DaewoonRating } from "./types";

/** 등급 → 독자용 문구 (규칙 15·25) */
export const RATING_KO: Record<DaewoonRating, string> = {
  유리: "힘이 붙는 시기",
  보통: "무난한 시기",
  주의: "조심해서 다뤄야 하는 시기",
  혼재: "도움과 부담이 함께 오는 시기",
};

export function ratingKoOf(rating: DaewoonRating): string {
  return RATING_KO[rating];
}

/** 십성 전체 (일간 제외) */
export const TEN_GOD_NAMES = [
  "비견",
  "겁재",
  "식신",
  "상관",
  "편재",
  "정재",
  "편관",
  "정관",
  "편인",
  "정인",
] as const satisfies readonly TenGod[];

export type TenGodCounts = Record<(typeof TEN_GOD_NAMES)[number], number>;

type PillarSlice = {
  position: "year" | "month" | "day" | "hour";
  stem: HeavenlyStem;
  branch: EarthlyBranch;
};

type YongPack = { yongsin: string; huisin: string; gisin: string };

type PartRating = "유리" | "주의" | "보통";

/**
 * 천간·지지 본기(정기) 기준 십성 개수.
 * 일간(日干) 자신은 세지 않는다. 일지 본기는 포함한다.
 */
export function countTenGods(
  dayMaster: HeavenlyStem,
  pillars: PillarSlice[],
): { ten_god_counts: TenGodCounts; missing_ten_gods: TenGod[] } {
  const ten_god_counts = Object.fromEntries(TEN_GOD_NAMES.map((g) => [g, 0])) as TenGodCounts;

  for (const p of pillars) {
    if (p.position !== "day") {
      const stemGod = getTenGod(dayMaster, p.stem);
      ten_god_counts[stemGod] += 1;
    }
    const branchGod = getBranchTenGod(dayMaster, p.branch);
    ten_god_counts[branchGod] += 1;
  }

  const missing_ten_gods = TEN_GOD_NAMES.filter((g) => ten_god_counts[g] === 0);
  return { ten_god_counts, missing_ten_gods };
}

function elementKoreanOfStem(stem: HeavenlyStem): string {
  return ELEMENT_KOREAN[ELEMENT_KEY[getHeavenlyStemElement(stem)]];
}

function elementKoreanOfBranch(branch: EarthlyBranch): string {
  return ELEMENT_KOREAN[ELEMENT_KEY[getEarthlyBranchElement(branch)]];
}

/** 단일 오행 vs 용/희/기 */
export function rateElement(el: string, yong: YongPack): PartRating {
  if (el === yong.yongsin || el === yong.huisin) return "유리";
  if (el === yong.gisin) return "주의";
  return "보통";
}

/** 천간·지지 평가 합성 */
export function combinePartRatings(stemRating: PartRating, branchRating: PartRating): DaewoonRating {
  if (stemRating === branchRating) return stemRating;
  if (stemRating === "보통") return branchRating;
  if (branchRating === "보통") return stemRating;
  return "혼재";
}

const FEMALE_ACTIVATES: Record<string, string> = {
  정관: "인연(배우자성)과 책임",
  편관: "인연(배우자성)과 책임",
  식신: "자녀·표현",
  상관: "자녀·표현",
  정재: "재물·실속",
  편재: "재물·실속",
  정인: "공부·문서·도움",
  편인: "공부·문서·도움",
  비견: "경쟁·동료",
  겁재: "경쟁·동료",
};

const MALE_ACTIVATES: Record<string, string> = {
  정재: "인연(배우자성)과 재물",
  편재: "인연(배우자성)과 재물",
  정관: "직장·책임",
  편관: "직장·책임",
  식신: "표현·자녀",
  상관: "표현·자녀",
  정인: "공부·문서·도움",
  편인: "공부·문서·도움",
  비견: "경쟁·동료",
  겁재: "경쟁·동료",
};

/** 라벨 → 풀어 쓴 문장 재료 */
export const ACTIVATES_TEXT_KO: Record<string, string> = {
  "공부·문서·도움": "배우고 문서를 다루며 도움을 받는 일",
  "경쟁·동료": "동료와 비교되고 겨루는 일",
  "자녀·표현": "표현하고 가르치는 일",
  "표현·자녀": "표현하고 가르치는 일",
  "재물·실속": "돈과 실속을 챙기는 일",
  "인연(배우자성)과 책임": "인연과 책임을 정하는 일",
  "인연(배우자성)과 재물": "인연과 재물을 챙기는 일",
  "직장·책임": "직장과 책임을 맡는 일",
};

/** 천간·지지 본기 십성 → 성별 영역 문구 (중복 제거) */
export function activatesKoOf(
  dayMaster: HeavenlyStem,
  stem: HeavenlyStem,
  branch: EarthlyBranch,
  gender: "male" | "female",
): string[] {
  const map = gender === "female" ? FEMALE_ACTIVATES : MALE_ACTIVATES;
  const gods = [getTenGod(dayMaster, stem), getBranchTenGod(dayMaster, branch)];
  const out: string[] = [];
  for (const g of gods) {
    const label = map[g];
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}

/** activates_ko 라벨 → activates_text_ko */
export function activatesTextKoOf(labels: string[]): string[] {
  const out: string[] = [];
  for (const label of labels) {
    const text = ACTIVATES_TEXT_KO[label] ?? label;
    if (!out.includes(text)) out.push(text);
  }
  return out;
}

/** rating_basis를 쉬운 한 문장으로 (대운 rating_why_ko) */
export function ratingWhyKoOf(
  stem: HeavenlyStem,
  branch: EarthlyBranch,
  yong: YongPack,
): string {
  const stemEl = elementKoreanOfStem(stem);
  const branchEl = elementKoreanOfBranch(branch);
  const yonghui: string[] = [];
  const gisin: string[] = [];
  for (const el of [stemEl, branchEl]) {
    if (el === yong.yongsin || el === yong.huisin) {
      if (!yonghui.includes(el)) yonghui.push(el);
    } else if (el === yong.gisin) {
      if (!gisin.includes(el)) gisin.push(el);
    }
  }
  if (yonghui.length === 0 && gisin.length === 0) {
    return "필요한 기운도 넘치는 기운도 크게 건드리지 않아서";
  }
  const parts: string[] = [];
  if (yonghui.length === 1) {
    parts.push(`부족한 ${yonghui[0]} 기운이 들어와서`);
  } else if (yonghui.length > 1) {
    parts.push(`부족한 ${yonghui.join("과 ")} 기운이 함께 들어와서`);
  }
  if (gisin.length === 1) {
    parts.push(`이미 강한 ${gisin[0]} 기운이 더해져서`);
  } else if (gisin.length > 1) {
    parts.push(`이미 강한 ${gisin.join("과 ")} 기운이 더해져서`);
  }
  return parts.join(" ");
}

/**
 * 대운 천간·지지를 각각 평가한 뒤 합성.
 * rating_basis에 천간 평가·지지 평가를 함께 적는다.
 */
export function rateDaewoon(
  stem: HeavenlyStem,
  branch: EarthlyBranch,
  yong: YongPack,
): {
  rating: DaewoonRating;
  rating_ko: string;
  rating_basis: string;
  rating_why_ko: string;
} {
  const stemEl = elementKoreanOfStem(stem);
  const branchEl = elementKoreanOfBranch(branch);
  const stemRating = rateElement(stemEl, yong);
  const branchRating = rateElement(branchEl, yong);
  const rating = combinePartRatings(stemRating, branchRating);

  const role = (el: string) => {
    if (el === yong.yongsin) return "용신";
    if (el === yong.huisin) return "희신";
    if (el === yong.gisin) return "기신";
    return "기타";
  };

  return {
    rating,
    rating_ko: ratingKoOf(rating),
    rating_basis: `천간${stemEl}(${role(stemEl)})→${stemRating}, 지지${branchEl}(${role(branchEl)})→${branchRating} → ${rating}`,
    rating_why_ko: ratingWhyKoOf(stem, branch, yong),
  };
}
