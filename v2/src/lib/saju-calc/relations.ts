import {
  getEarthlyBranchElement,
  getHeavenlyStemElement,
  type EarthlyBranch,
  type HeavenlyStem,
} from "manseryeok";
import {
  BRANCH_BREAKS,
  BRANCH_CLASHES,
  BRANCH_HARMS,
  ELEMENT_KEY,
  ELEMENT_KOREAN,
  MUTUAL_PUNISHMENT,
  SELF_PUNISHMENT,
  SIX_COMBINATIONS,
  STEM_COMBINATIONS,
  THREE_PUNISHMENTS,
  branchHanja,
  stemHanja,
} from "@/lib/saju/tables";

export type RelationPillar = {
  position: "year" | "month" | "day" | "hour";
  stem: HeavenlyStem;
  branch: EarthlyBranch;
};

export type RelationItem = {
  type: "합" | "충" | "형" | "파" | "해";
  /** 기계용 키 (예: year-hour:午未) */
  key: string;
  /** 독자용 한글 설명 */
  text_ko: string;
};

export type RelationsResult = {
  hap: string[];
  chung: string[];
  hyeong: string[];
  pa: string[];
  hae: string[];
  /** 규칙 24용 — relations[].text_ko */
  list: RelationItem[];
};

/** 세운·월운·대운 vs 원국 */
export type LuckRelationsResult = {
  hap: string[];
  chung: string[];
  hyeong: string[];
  pa: string[];
  hae: string[];
  list: RelationItem[];
};

export type LuckRelationScope = "year" | "month" | "daewoon";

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

const LUCK_PREFIX: Record<LuckRelationScope, string> = {
  year: "이 해의",
  month: "이 달의",
  daewoon: "이 대운의",
};

const sameMembers = <T>(pair: T[], a: T, b: T) =>
  (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);

function label(a: RelationPillar, b: RelationPillar, hanja: string) {
  return `${a.position}-${b.position}:${hanja}`;
}

/** 받침 유무로 와/과 */
export function particle(word: string): string {
  const hangul = [...word].reverse().find((ch) => {
    const code = ch.charCodeAt(0);
    return code >= 0xac00 && code <= 0xd7a3;
  });
  if (!hangul) return "와";
  return (hangul.charCodeAt(0) - 0xac00) % 28 === 0 ? "와" : "과";
}

/** 술토(戌), 경금(庚) */
export function stemLabelKo(stem: HeavenlyStem): string {
  const el = ELEMENT_KOREAN[ELEMENT_KEY[getHeavenlyStemElement(stem)]];
  return `${stem}${el}(${stemHanja(stem)})`;
}

export function branchLabelKo(branch: EarthlyBranch): string {
  const el = ELEMENT_KOREAN[ELEMENT_KEY[getEarthlyBranchElement(branch)]];
  return `${branch}${el}(${branchHanja(branch)})`;
}

function typeClause(type: RelationItem["type"]): string {
  if (type === "파" || type === "해") return `${type}를 이룹니다`;
  return `${type}을 이룹니다`;
}

/** 원국↔원국: "내 일지 술토(戌)와 내 년지 진토(辰)가 충을 이룹니다" */
export function textKoNatalPair(
  type: RelationItem["type"],
  aPos: string,
  aLabel: string,
  bPos: string,
  bLabel: string,
): string {
  const left = `내 ${aPos} ${aLabel}`;
  const right = `내 ${bPos} ${bLabel}`;
  return `${left}${particle(aLabel)} ${right}가 ${typeClause(type)}`;
}

/** 운↔원국: "이 달의 술토(戌)와 내 일지 진토(辰)가 충을 이룹니다" */
export function textKoLuckPair(
  type: RelationItem["type"],
  scope: LuckRelationScope,
  luckLabel: string,
  natalPos: string,
  natalLabel: string,
): string {
  const left = `${LUCK_PREFIX[scope]} ${luckLabel}`;
  const right = `내 ${natalPos} ${natalLabel}`;
  return `${left}${particle(luckLabel)} ${right}가 ${typeClause(type)}`;
}

function pushItem(
  list: RelationItem[],
  buckets: Record<string, string[]>,
  type: RelationItem["type"],
  key: string,
  text_ko: string,
) {
  const bucket =
    type === "합"
      ? "hap"
      : type === "충"
        ? "chung"
        : type === "형"
          ? "hyeong"
          : type === "파"
            ? "pa"
            : "hae";
  buckets[bucket]!.push(key);
  list.push({ type, key, text_ko });
}

function emptyBuckets(): Record<string, string[]> {
  return { hap: [], chung: [], hyeong: [], pa: [], hae: [] };
}

/** 합·충·형·파·해. 시주 없으면 해당 기둥 쌍만 제외. */
export function buildRelations(pillars: RelationPillar[]): RelationsResult {
  const buckets = emptyBuckets();
  const list: RelationItem[] = [];

  for (let i = 0; i < pillars.length; i++) {
    for (let j = i + 1; j < pillars.length; j++) {
      const a = pillars[i]!;
      const b = pillars[j]!;
      const stemPair = `${stemHanja(a.stem)}${stemHanja(b.stem)}`;
      const branchPair = `${branchHanja(a.branch)}${branchHanja(b.branch)}`;

      if (STEM_COMBINATIONS.some((c) => sameMembers(c.members, a.stem, b.stem))) {
        const key = label(a, b, stemPair);
        pushItem(
          list,
          buckets,
          "합",
          key,
          textKoNatalPair(
            "합",
            POS_STEM[a.position],
            stemLabelKo(a.stem),
            POS_STEM[b.position],
            stemLabelKo(b.stem),
          ),
        );
      }
      if (SIX_COMBINATIONS.some((c) => sameMembers(c.members, a.branch, b.branch))) {
        const key = label(a, b, branchPair);
        pushItem(
          list,
          buckets,
          "합",
          key,
          textKoNatalPair(
            "합",
            POS_BRANCH[a.position],
            branchLabelKo(a.branch),
            POS_BRANCH[b.position],
            branchLabelKo(b.branch),
          ),
        );
      }
      if (BRANCH_CLASHES.some((p) => sameMembers(p, a.branch, b.branch))) {
        const key = label(a, b, branchPair);
        pushItem(
          list,
          buckets,
          "충",
          key,
          textKoNatalPair(
            "충",
            POS_BRANCH[a.position],
            branchLabelKo(a.branch),
            POS_BRANCH[b.position],
            branchLabelKo(b.branch),
          ),
        );
      }
      if (BRANCH_BREAKS.some((p) => sameMembers(p, a.branch, b.branch))) {
        const key = label(a, b, branchPair);
        pushItem(
          list,
          buckets,
          "파",
          key,
          textKoNatalPair(
            "파",
            POS_BRANCH[a.position],
            branchLabelKo(a.branch),
            POS_BRANCH[b.position],
            branchLabelKo(b.branch),
          ),
        );
      }
      if (BRANCH_HARMS.some((p) => sameMembers(p, a.branch, b.branch))) {
        const key = label(a, b, branchPair);
        pushItem(
          list,
          buckets,
          "해",
          key,
          textKoNatalPair(
            "해",
            POS_BRANCH[a.position],
            branchLabelKo(a.branch),
            POS_BRANCH[b.position],
            branchLabelKo(b.branch),
          ),
        );
      }
      const mutual = sameMembers(MUTUAL_PUNISHMENT, a.branch, b.branch);
      const self = a.branch === b.branch && SELF_PUNISHMENT.includes(a.branch);
      if (mutual || self) {
        const key = label(a, b, branchPair);
        pushItem(
          list,
          buckets,
          "형",
          key,
          textKoNatalPair(
            "형",
            POS_BRANCH[a.position],
            branchLabelKo(a.branch),
            POS_BRANCH[b.position],
            branchLabelKo(b.branch),
          ),
        );
      }
    }
  }

  for (const group of THREE_PUNISHMENTS) {
    const hits = pillars.filter((p) => group.includes(p.branch));
    const distinct = new Set(hits.map((p) => p.branch));
    if (distinct.size >= 2) {
      const hanja = hits.map((p) => branchHanja(p.branch)).join("");
      const key = `삼형:${hanja}`;
      const parts = hits.map(
        (p) => `내 ${POS_BRANCH[p.position]} ${branchLabelKo(p.branch)}`,
      );
      const joined = parts.join("·");
      // 세 글자 모두 → 삼형, 두 글자만 → 형(삼형의 일부). 자묘·자형은 위에서 "형"만.
      const clause =
        distinct.size >= 3 ? "삼형을 이룹니다" : "형(삼형의 일부)을 이룹니다";
      pushItem(list, buckets, "형", key, `${joined}가 ${clause}`);
    }
  }

  return {
    hap: buckets.hap!,
    chung: buckets.chung!,
    hyeong: buckets.hyeong!,
    pa: buckets.pa!,
    hae: buckets.hae!,
    list,
  };
}

/**
 * 운(대운·세운·월운) 간지 vs 원국 합충형파해.
 * text_ko: "이 달의 술토(戌)와 내 일지 진토(辰)가 충을 이룹니다"
 */
export function buildLuckRelations(
  natal: RelationPillar[],
  stem: HeavenlyStem,
  branch: EarthlyBranch,
  scope: LuckRelationScope,
): LuckRelationsResult {
  const buckets = emptyBuckets();
  const list: RelationItem[] = [];
  const luckStem = stemLabelKo(stem);
  const luckBranch = branchLabelKo(branch);

  for (const p of natal) {
    const stemPair = `${stemHanja(stem)}${stemHanja(p.stem)}`;
    const branchPair = `${branchHanja(branch)}${branchHanja(p.branch)}`;

    if (STEM_COMBINATIONS.some((c) => sameMembers(c.members, stem, p.stem))) {
      const key = `${POS_STEM[p.position]}:${stemPair}`;
      pushItem(
        list,
        buckets,
        "합",
        key,
        textKoLuckPair("합", scope, luckStem, POS_STEM[p.position], stemLabelKo(p.stem)),
      );
    }
    if (SIX_COMBINATIONS.some((c) => sameMembers(c.members, branch, p.branch))) {
      const key = `${POS_BRANCH[p.position]}:${branchPair}`;
      pushItem(
        list,
        buckets,
        "합",
        key,
        textKoLuckPair("합", scope, luckBranch, POS_BRANCH[p.position], branchLabelKo(p.branch)),
      );
    }
    if (BRANCH_CLASHES.some((pair) => sameMembers(pair, branch, p.branch))) {
      const key = `${POS_BRANCH[p.position]}:${branchPair}`;
      pushItem(
        list,
        buckets,
        "충",
        key,
        textKoLuckPair("충", scope, luckBranch, POS_BRANCH[p.position], branchLabelKo(p.branch)),
      );
    }
    if (BRANCH_BREAKS.some((pair) => sameMembers(pair, branch, p.branch))) {
      const key = `${POS_BRANCH[p.position]}:${branchPair}`;
      pushItem(
        list,
        buckets,
        "파",
        key,
        textKoLuckPair("파", scope, luckBranch, POS_BRANCH[p.position], branchLabelKo(p.branch)),
      );
    }
    if (BRANCH_HARMS.some((pair) => sameMembers(pair, branch, p.branch))) {
      const key = `${POS_BRANCH[p.position]}:${branchPair}`;
      pushItem(
        list,
        buckets,
        "해",
        key,
        textKoLuckPair("해", scope, luckBranch, POS_BRANCH[p.position], branchLabelKo(p.branch)),
      );
    }
    const mutual = sameMembers(MUTUAL_PUNISHMENT, branch, p.branch);
    const self = branch === p.branch && SELF_PUNISHMENT.includes(branch);
    if (mutual || self) {
      const key = `${POS_BRANCH[p.position]}:${branchPair}`;
      pushItem(
        list,
        buckets,
        "형",
        key,
        textKoLuckPair("형", scope, luckBranch, POS_BRANCH[p.position], branchLabelKo(p.branch)),
      );
    }
  }

  const withExt = [...natal.map((p) => p.branch), branch];
  for (const group of THREE_PUNISHMENTS) {
    const hits = group.filter((b) => withExt.includes(b));
    const distinct = new Set(hits);
    if (distinct.size >= 2 && group.includes(branch)) {
      const natalHits = natal.filter((p) => group.includes(p.branch));
      const hanja = [branchHanja(branch), ...natalHits.map((p) => branchHanja(p.branch))].join("");
      const key = `삼형:${hanja}`;
      const natalParts = natalHits
        .map((p) => `내 ${POS_BRANCH[p.position]} ${branchLabelKo(p.branch)}`)
        .join("·");
      const clause =
        distinct.size >= 3 ? "삼형을 이룹니다" : "형(삼형의 일부)을 이룹니다";
      const text = natalParts
        ? `${LUCK_PREFIX[scope]} ${luckBranch}${particle(luckBranch)} ${natalParts}가 ${clause}`
        : `${LUCK_PREFIX[scope]} ${luckBranch}가 ${clause}`;
      pushItem(list, buckets, "형", key, text);
    }
  }

  return {
    hap: buckets.hap!,
    chung: buckets.chung!,
    hyeong: buckets.hyeong!,
    pa: buckets.pa!,
    hae: buckets.hae!,
    list,
  };
}
