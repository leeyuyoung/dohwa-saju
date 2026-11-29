import {
  getHeavenlyStemElement,
  getTenGod,
  type EarthlyBranch,
  type HeavenlyStem,
  type TenGod,
} from "manseryeok";
import {
  ELEMENT_KEY,
  ELEMENT_KOREAN,
  ELEMENT_ORDER,
  GENERATES,
  HIDDEN_STEMS,
  type FiveElementKey,
  type HiddenStemRole,
} from "@/lib/saju/tables";
import type { StrengthLevel } from "./types";

const STEM_W = 10;
/** 오행 분포용 지장간 가중(정수). 신강약 위치 가중과는 별개. */
const HIDDEN_W = { 정기: 7, 중기: 3, 여기: 1 } as const;

export type ElementScores = Record<FiveElementKey, number>;

/** 천간·지지(지장간 가중) 오행 점수 */
export function scoreElements(stems: HeavenlyStem[], branches: EarthlyBranch[]): ElementScores {
  const scores: ElementScores = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const stem of stems) {
    scores[ELEMENT_KEY[getHeavenlyStemElement(stem)]] += STEM_W;
  }
  for (const branch of branches) {
    const hidden = HIDDEN_STEMS[branch];
    for (const role of ["정기", "중기", "여기"] as const) {
      const hs = hidden[role];
      if (hs) scores[ELEMENT_KEY[getHeavenlyStemElement(hs)]] += HIDDEN_W[role];
    }
  }
  return scores;
}

/** 위치별 가중치(합 100). 일간은 제외. */
export const STRENGTH_POSITION_WEIGHT = {
  monthBranch: 30,
  dayBranch: 20,
  yearBranch: 10,
  hourBranch: 10,
  yearStem: 10,
  monthStem: 10,
  hourStem: 10,
} as const;

/** 지장간 비율. 결측 역할은 있는 역할끼리 정규화한다. */
export const HIDDEN_STEM_RATIO: Record<HiddenStemRole, number> = {
  정기: 0.6,
  중기: 0.3,
  여기: 0.1,
};

const ALLY_GODS: ReadonlySet<TenGod> = new Set(["비견", "겁재", "정인", "편인"]);
const ENEMY_GODS: ReadonlySet<TenGod> = new Set([
  "식신",
  "상관",
  "정재",
  "편재",
  "정관",
  "편관",
]);

export type StrengthPillar = {
  position: "year" | "month" | "day" | "hour";
  stem: HeavenlyStem;
  branch: EarthlyBranch;
};

export type StrengthScoreLine = {
  label: string;
  weight: number;
  ally: number;
  enemy: number;
  detail: string;
};

export type StrengthDebug = {
  lines: StrengthScoreLine[];
  allyRaw: number;
  enemyRaw: number;
  weightSum: number;
  /** 100점 만점 정규화 아군 점수 */
  allyScore: number;
  enemyScore: number;
  level: StrengthLevel;
};

export type StrengthResult = {
  level: StrengthLevel;
  /** 예: "아군 53.0/100 → 중화 (월지 사 비겁·인 기여 …)" */
  basis: string;
  allyScore: number;
  enemyScore: number;
  debug: StrengthDebug;
};

function isAlly(god: TenGod): boolean {
  return ALLY_GODS.has(god);
}

function hiddenRoles(branch: EarthlyBranch): { role: HiddenStemRole; stem: HeavenlyStem; ratio: number }[] {
  const table = HIDDEN_STEMS[branch];
  const present: { role: HiddenStemRole; stem: HeavenlyStem; raw: number }[] = [];
  for (const role of ["정기", "중기", "여기"] as const) {
    const stem = table[role];
    if (stem) present.push({ role, stem, raw: HIDDEN_STEM_RATIO[role] });
  }
  const rawSum = present.reduce((s, p) => s + p.raw, 0);
  return present.map((p) => ({ role: p.role, stem: p.stem, ratio: p.raw / rawSum }));
}

function scoreStemContribution(
  label: string,
  weight: number,
  dayMaster: HeavenlyStem,
  stem: HeavenlyStem,
): StrengthScoreLine {
  const god = getTenGod(dayMaster, stem);
  const ally = isAlly(god) ? weight : 0;
  const enemy = ENEMY_GODS.has(god) ? weight : 0;
  return {
    label,
    weight,
    ally,
    enemy,
    detail: `${stem}(${god})`,
  };
}

function scoreBranchContribution(
  label: string,
  weight: number,
  dayMaster: HeavenlyStem,
  branch: EarthlyBranch,
): StrengthScoreLine {
  const parts: string[] = [];
  let ally = 0;
  let enemy = 0;
  for (const { role, stem, ratio } of hiddenRoles(branch)) {
    const w = weight * ratio;
    const god = getTenGod(dayMaster, stem);
    if (isAlly(god)) ally += w;
    else if (ENEMY_GODS.has(god)) enemy += w;
    parts.push(`${role}${stem}(${god})×${ratio.toFixed(2)}`);
  }
  return {
    label,
    weight,
    ally,
    enemy,
    detail: `${branch}[${parts.join(", ")}]`,
  };
}

/**
 * 신강약(점수제).
 * 아군=비겁+인성, 적군=식상+재성+관성.
 * 시주 없으면 시간·시지 가중을 빼고 100으로 재정규화.
 */
export function calcStrength(
  pillars: StrengthPillar[],
  dayMaster: HeavenlyStem,
  options?: { hasHour?: boolean },
): StrengthResult {
  const hasHour = options?.hasHour ?? pillars.some((p) => p.position === "hour");
  const by = Object.fromEntries(pillars.map((p) => [p.position, p])) as Record<
    StrengthPillar["position"],
    StrengthPillar | undefined
  >;

  const lines: StrengthScoreLine[] = [];
  const year = by.year;
  const month = by.month;
  const day = by.day;
  const hour = by.hour;

  if (year) {
    lines.push(scoreStemContribution("연간", STRENGTH_POSITION_WEIGHT.yearStem, dayMaster, year.stem));
    lines.push(scoreBranchContribution("연지", STRENGTH_POSITION_WEIGHT.yearBranch, dayMaster, year.branch));
  }
  if (month) {
    lines.push(scoreStemContribution("월간", STRENGTH_POSITION_WEIGHT.monthStem, dayMaster, month.stem));
    lines.push(
      scoreBranchContribution("월지", STRENGTH_POSITION_WEIGHT.monthBranch, dayMaster, month.branch),
    );
  }
  if (day) {
    // 일간 제외. 일지만 반영.
    lines.push(scoreBranchContribution("일지", STRENGTH_POSITION_WEIGHT.dayBranch, dayMaster, day.branch));
  }
  if (hasHour && hour) {
    lines.push(scoreStemContribution("시간", STRENGTH_POSITION_WEIGHT.hourStem, dayMaster, hour.stem));
    lines.push(
      scoreBranchContribution("시지", STRENGTH_POSITION_WEIGHT.hourBranch, dayMaster, hour.branch),
    );
  }

  const allyRaw = lines.reduce((s, l) => s + l.ally, 0);
  const enemyRaw = lines.reduce((s, l) => s + l.enemy, 0);
  const weightSum = lines.reduce((s, l) => s + l.weight, 0);
  const scale = weightSum > 0 ? 100 / weightSum : 1;
  const allyScore = Math.round(allyRaw * scale * 10) / 10;
  const enemyScore = Math.round(enemyRaw * scale * 10) / 10;

  const level: StrengthLevel = allyScore >= 55 ? "신강" : allyScore <= 45 ? "신약" : "중화";

  const topAlly = [...lines]
    .filter((l) => l.ally > 0)
    .sort((a, b) => b.ally - a.ally)
    .slice(0, 3)
    .map((l) => `${l.label}+${(l.ally * scale).toFixed(1)}`)
    .join(", ");

  const basis = [
    `아군 ${allyScore}/100`,
    `적군 ${enemyScore}/100`,
    `→ ${level}`,
    hasHour ? null : "시주없음·가중 재정규화",
    topAlly ? `기여 ${topAlly}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const debug: StrengthDebug = {
    lines,
    allyRaw,
    enemyRaw,
    weightSum,
    allyScore,
    enemyScore,
    level,
  };

  return { level, basis, allyScore, enemyScore, debug };
}

export function formatStrengthDebug(debug: StrengthDebug): string {
  const scale = debug.weightSum > 0 ? 100 / debug.weightSum : 1;
  const rows = debug.lines.map((l) => {
    const a = (l.ally * scale).toFixed(1);
    const e = (l.enemy * scale).toFixed(1);
    return `  ${l.label}(w=${l.weight}): 아군 ${a} / 적군 ${e} | ${l.detail}`;
  });
  return [
    `[신강약 디버그] 가중합 ${debug.weightSum} → ×${scale.toFixed(4)}`,
    ...rows,
    `  합계 아군 ${debug.allyScore} / 적군 ${debug.enemyScore} → ${debug.level}`,
  ].join("\n");
}

const GYEOK_NAME: Record<TenGod, string> = {
  비견: "건록격",
  겁재: "양인격",
  식신: "식신격",
  상관: "상관격",
  편재: "편재격",
  정재: "정재격",
  편관: "편관격",
  정관: "정관격",
  편인: "편인격",
  정인: "정인격",
};

/** 월지 지장간 본기(정기) 십성 → 격국 */
export function calcGyeokguk(
  dayMaster: HeavenlyStem,
  monthBranch: EarthlyBranch,
): { name: string; basis: string; bongi: HeavenlyStem; tenGod: TenGod } {
  const bongi = HIDDEN_STEMS[monthBranch].정기!;
  const tenGod = getTenGod(dayMaster, bongi);
  return {
    name: GYEOK_NAME[tenGod],
    basis: `월지 ${monthBranch}, 본기 ${bongi}, ${tenGod}`,
    bongi,
    tenGod,
  };
}

/** 용신이 생하는 오행의 역: 희신 = 용신을 생하는 오행 */
const GENERATED_BY: Record<FiveElementKey, FiveElementKey> = {
  wood: "water",
  fire: "wood",
  earth: "fire",
  metal: "earth",
  water: "metal",
};

/** 용신을 극하는 오행 */
const CONTROLLED_BY: Record<FiveElementKey, FiveElementKey> = {
  wood: "metal",
  fire: "water",
  earth: "wood",
  metal: "fire",
  water: "earth",
};

function tenGodElement(dayMaster: HeavenlyStem, category: "비겁" | "인성" | "식상" | "재성" | "관성"): FiveElementKey {
  const dm = ELEMENT_KEY[getHeavenlyStemElement(dayMaster)];
  switch (category) {
    case "비겁":
      return dm;
    case "인성":
      return GENERATED_BY[dm];
    case "식상":
      return GENERATES[dm];
    case "재성":
      return GENERATES[GENERATES[dm]];
    case "관성":
      return CONTROLLED_BY[dm];
  }
}

function weakestAmong(scores: ElementScores, candidates: FiveElementKey[]): FiveElementKey {
  let best = candidates[0]!;
  let bestScore = scores[best];
  for (const el of candidates) {
    const s = scores[el];
    if (s < bestScore || (s === bestScore && ELEMENT_ORDER.indexOf(el) < ELEMENT_ORDER.indexOf(best))) {
      best = el;
      bestScore = s;
    }
  }
  return best;
}

export type YongsinResult = {
  yongsin: string;
  huisin: string;
  gisin: string;
  basis: string;
  debug: {
    strength: StrengthLevel;
    candidates: FiveElementKey[];
    picked: FiveElementKey;
    elementScores: ElementScores;
  };
};

/**
 * 용신·희신·기신 (1차: 억부만).
 *
 * 확장 지점(미구현):
 * - 조후(調候): 월령 한난에 따른 수·화 보정
 * - 통관(通關): 충돌 오행 사이 매개 오행
 * - 병약(病藥): 과다 오행을 억제·소통하는 약신
 */
export function calcYongsin(
  dayMaster: HeavenlyStem,
  strength: StrengthLevel,
  elements: ElementScores,
): YongsinResult {
  let candidates: FiveElementKey[];
  let rule: string;

  if (strength === "신강") {
    candidates = [
      tenGodElement(dayMaster, "식상"),
      tenGodElement(dayMaster, "재성"),
      tenGodElement(dayMaster, "관성"),
    ];
    rule = "신강·억부: 식상·재성·관성 중 최약";
  } else if (strength === "신약") {
    candidates = [tenGodElement(dayMaster, "인성"), tenGodElement(dayMaster, "비겁")];
    rule = "신약·억부: 인성·비겁 중 최약";
  } else {
    candidates = [...ELEMENT_ORDER];
    rule = "중화·억부: 오행 최약";
  }

  // unique preserve order
  const uniq = [...new Set(candidates)];
  const picked = weakestAmong(elements, uniq);
  const hui = GENERATED_BY[picked];
  const gi = CONTROLLED_BY[picked];

  const candDetail = uniq.map((el) => `${ELEMENT_KOREAN[el]}${elements[el]}`).join("/");

  return {
    yongsin: ELEMENT_KOREAN[picked],
    huisin: ELEMENT_KOREAN[hui],
    gisin: ELEMENT_KOREAN[gi],
    basis: `${rule} → 용신 ${ELEMENT_KOREAN[picked]}(${elements[picked]}) · 후보 ${candDetail}`,
    debug: { strength, candidates: uniq, picked, elementScores: { ...elements } },
  };
}
