import type { EarthlyBranch, HeavenlyStem } from "manseryeok";

type Triad = {
  members: EarthlyBranch[];
  dohwa: EarthlyBranch;
  hwagae: EarthlyBranch;
  yeokma: EarthlyBranch;
};

const TRIADS: Triad[] = [
  { members: ["인", "오", "술"], dohwa: "묘", hwagae: "술", yeokma: "신" },
  { members: ["신", "자", "진"], dohwa: "유", hwagae: "진", yeokma: "인" },
  { members: ["사", "유", "축"], dohwa: "오", hwagae: "축", yeokma: "해" },
  { members: ["해", "묘", "미"], dohwa: "자", hwagae: "미", yeokma: "사" },
];

const HONGYEOM: Record<HeavenlyStem, EarthlyBranch> = {
  갑: "오",
  을: "오",
  병: "인",
  정: "미",
  무: "진",
  기: "진",
  경: "술",
  신: "유",
  임: "자",
  계: "신",
};

/** 일간 → 천을귀인 지지 */
const CHEONEUL: Record<HeavenlyStem, EarthlyBranch[]> = {
  갑: ["축", "미"],
  을: ["자", "신"],
  병: ["해", "유"],
  정: ["해", "유"],
  무: ["축", "미"],
  기: ["자", "신"],
  경: ["인", "오"],
  신: ["인", "오"],
  임: ["사", "묘"],
  계: ["사", "묘"],
};

/** 일간 → 문창귀인 지지 */
const MUNCHANG: Record<HeavenlyStem, EarthlyBranch> = {
  갑: "사",
  을: "오",
  병: "신",
  정: "유",
  무: "신",
  기: "유",
  경: "해",
  신: "자",
  임: "인",
  계: "묘",
};

function triadOf(branch: EarthlyBranch): Triad {
  return TRIADS.find((t) => t.members.includes(branch))!;
}

export type PillarBranches = Partial<Record<"year" | "month" | "day" | "hour", EarthlyBranch>>;

/**
 * 주요 신살. 년·일지 삼합 기준(도화·화개·역마) + 일간 표(홍염·천을·문창).
 * 시주가 없으면 시주 의존 판정만 건너뛴다.
 */
export function collectSinsal(dayMaster: HeavenlyStem, branches: PillarBranches): string[] {
  const present = Object.values(branches).filter(Boolean) as EarthlyBranch[];
  const has = (b: EarthlyBranch) => present.includes(b);
  const found = new Set<string>();

  const bases = [branches.year, branches.day].filter(Boolean) as EarthlyBranch[];
  for (const base of bases) {
    const t = triadOf(base);
    if (has(t.dohwa)) found.add("도화");
    if (has(t.hwagae)) found.add("화개");
    if (has(t.yeokma)) found.add("역마");
  }

  if (has(HONGYEOM[dayMaster])) found.add("홍염");
  if (CHEONEUL[dayMaster].some(has)) found.add("천을귀인");
  if (has(MUNCHANG[dayMaster])) found.add("문창");

  return [...found];
}
