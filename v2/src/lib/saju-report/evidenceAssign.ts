import fs from "node:fs";
import path from "node:path";
import type { ChapterMeta } from "./types";

const POS_STEM: Record<string, string> = {
  year: "년간",
  month: "월간",
  day: "일간",
  hour: "시간",
};

const POS_BRANCH: Record<string, string> = {
  year: "년지",
  month: "월지",
  day: "일지",
  hour: "시지",
};

const ELEMENT_KO: Record<string, string> = {
  wood: "목",
  fire: "화",
  earth: "토",
  metal: "금",
  water: "수",
};

const BRANCH_ELEMENT: Record<string, string> = {
  子: "수",
  亥: "수",
  寅: "목",
  卯: "목",
  巳: "화",
  午: "화",
  申: "금",
  酉: "금",
  辰: "토",
  戌: "토",
  丑: "토",
  未: "토",
};

const STEM_ELEMENT: Record<string, string> = {
  甲: "목",
  乙: "목",
  丙: "화",
  丁: "화",
  戊: "토",
  己: "토",
  庚: "금",
  辛: "금",
  壬: "수",
  癸: "수",
};

type TenGodEntry = {
  position?: string;
  stemOrBranch?: string;
  name?: string;
};

export type EvidenceMapChapter = {
  lens: string;
  fields: string[];
  mode: string;
  note?: string;
  require_timeseries?: boolean;
  subsection_daewoon_index?: Record<string, number>;
  overview_subsections?: number[];
};

export type EvidenceMap = Record<string, EvidenceMapChapter>;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}

function pushUnique(pool: string[], item: string) {
  const t = item.trim();
  if (!t || pool.includes(t)) return;
  pool.push(t);
}

function pickFields(saju: unknown, fields: string[]): Record<string, unknown> {
  const root = asRecord(saju) ?? {};
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f in root) out[f] = root[f];
  }
  return out;
}

function daewoonList(saju: unknown): Record<string, unknown>[] {
  const root = asRecord(saju);
  const dw = asRecord(root?.daewoon);
  return Array.isArray(dw?.list) ? (dw!.list as Record<string, unknown>[]) : [];
}

function seunList(saju: unknown): Record<string, unknown>[] {
  const root = asRecord(saju);
  return Array.isArray(root?.seun_10y) ? (root!.seun_10y as Record<string, unknown>[]) : [];
}

function wolunList(saju: unknown): Record<string, unknown>[] {
  const root = asRecord(saju);
  return Array.isArray(root?.wolun_2027) ? (root!.wolun_2027 as Record<string, unknown>[]) : [];
}

function activatesTextOf(d: Record<string, unknown>): string[] {
  if (Array.isArray(d.activates_text_ko) && d.activates_text_ko.length > 0) {
    return d.activates_text_ko as string[];
  }
  if (Array.isArray(d.activates_ko)) return d.activates_ko as string[];
  return [];
}

function formatDaewoonItem(d: Record<string, unknown>): string {
  const ganji = String(d.ganji ?? "");
  const stemEl = STEM_ELEMENT[ganji[0] ?? ""] ?? "?";
  const branchEl = BRANCH_ELEMENT[ganji[1] ?? ""] ?? "?";
  const ratingKo = String(d.rating_ko ?? "");
  const why = String(d.rating_why_ko ?? "");
  const act = activatesTextOf(d).join("/");
  return [
    `나이 ${d.age}(대운수)`,
    `간지 ${ganji}`,
    `오행 천간${stemEl}/지지${branchEl}`,
    `십성 ${d.ten_god}`,
    `rating_ko ${ratingKo || "(없음)"}`,
    `rating_why_ko ${why || "(없음)"}`,
    `activates_text_ko ${act || "(없음)"}`,
  ].join(", ");
}

function patternLinkHint(tenGod: string, saju: unknown): string {
  const tg = String(tenGod);
  const wealth = tg === "정재" || tg === "편재";
  const guan = tg === "정관" || tg === "편관";
  const sik = tg === "식신" || tg === "상관";
  const hints: string[] = [];
  if (wealth) {
    hints.push(
      ...patternsNamed(saju, ["무재"]),
      `liuqin 배우자성/재물 연결 가능`,
    );
  }
  if (guan) {
    hints.push(...patternsNamed(saju, ["상관견관", "관살혼잡"]));
  }
  if (sik) {
    hints.push(...patternsNamed(saju, ["식신 부재"]));
  }
  const filtered = hints.filter(Boolean);
  return filtered.length ? filtered.join("; ") : "원국 special_patterns·liuqin과 한 가지 이상 연결";
}

function tenGodPositions(saju: unknown, names: string[]): string[] {
  const root = asRecord(saju);
  const list = Array.isArray(root?.ten_gods) ? root!.ten_gods : [];
  const out: string[] = [];
  for (const raw of list) {
    const tg = asRecord(raw) as TenGodEntry | null;
    if (!tg?.name || tg.name === "일간") continue;
    if (!names.includes(tg.name)) continue;
    const pos = String(tg.position ?? "");
    const label = tg.stemOrBranch === "branch" ? POS_BRANCH[pos] : POS_STEM[pos];
    if (!label) continue;
    out.push(`${label} ${tg.name}`);
  }
  return out;
}

function patternsNamed(saju: unknown, names: string[]): string[] {
  const root = asRecord(saju);
  const list = Array.isArray(root?.special_patterns) ? root!.special_patterns : [];
  return list
    .map((p) => asRecord(p))
    .filter((p): p is Record<string, unknown> => !!p && names.includes(String(p.name ?? "")))
    .map((p) => `${p.name}: ${p.basis}`);
}

/** prompts/evidence-map.json 로드 */
export function loadEvidenceMap(promptsDir: string): EvidenceMap {
  const file = path.join(promptsDir, "evidence-map.json");
  const raw = fs.readFileSync(file, "utf8");
  const parsed = JSON.parse(raw) as EvidenceMap;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("evidence-map.json이 올바르지 않습니다");
  }
  return parsed;
}

/**
 * 장별 렌즈 방식으로 소제목별 우선 근거 텍스트를 만든다.
 * (구 순환 배정은 삭제됨)
 */
export function formatEvidenceAssignment(
  meta: ChapterMeta,
  saju: unknown,
  evidenceMap: EvidenceMap,
): string {
  const cfg = evidenceMap[String(meta.chapter)];
  if (!cfg) return "없음";

  const lines: string[] = [];
  lines.push(`렌즈: ${cfg.lens}`);
  if (cfg.note) lines.push(`지시: ${cfg.note}`);
  if (meta.chapter === 1) {
    lines.push("각 소제목은 배정된 근거를 중심으로 쓰고, 다른 근거는 필요할 때 한 번만 언급한다.");
  } else {
    lines.push(
      "배정된 근거는 소제목에서 무엇을 말할지 고르는 재료다. 근거 용어를 본문에 쓰는 것은 선택이며, 쓰더라도 소제목당 한 구절이면 충분하다.",
    );
  }
  lines.push("");

  switch (cfg.mode) {
    case "daewoon_age_subsections":
      lines.push(...formatDaewoonAgeSubsections(meta, saju, cfg));
      break;
    case "daewoon_full":
      lines.push(...formatDaewoonFull(saju));
      break;
    case "wealth":
      lines.push(...formatWealth(saju));
      break;
    case "career":
      lines.push(...formatCareer(saju));
      break;
    case "romance":
      lines.push(...formatRomance(meta, saju));
      break;
    case "family":
      lines.push(...formatFamily(meta, saju));
      break;
    case "relations_social":
      lines.push(...formatSocial(saju));
      break;
    case "health":
      lines.push(...formatHealth(saju));
      break;
    case "seun_decade":
      lines.push(...formatSeunDecade(meta, saju));
      break;
    case "seun_2027":
    case "seun_2027_topics":
      lines.push(...formatSeun2027(saju, cfg.mode === "seun_2027_topics"));
      break;
    case "wolun_months":
      lines.push(...formatWolunMonths(meta, saju));
      break;
    case "chapter_fields":
    default:
      lines.push(...formatChapterFields(meta, saju, cfg));
      break;
  }

  return lines.join("\n");
}

function formatChapterFields(
  meta: ChapterMeta,
  saju: unknown,
  cfg: EvidenceMapChapter,
): string[] {
  const slice = pickFields(saju, cfg.fields);
  const json = JSON.stringify(slice, null, 2);
  const lines = [`[장 공통 근거 JSON]`, json, "", "[소제목별]"];
  for (let i = 0; i < meta.subsections.length; i++) {
    lines.push(`${i + 1}. ${meta.subsections[i]} — 위 JSON에서 소제목 주제에 맞는 항목을 골라 쓴다.`);
  }
  return lines;
}

function formatDaewoonAgeSubsections(
  meta: ChapterMeta,
  saju: unknown,
  cfg: EvidenceMapChapter,
): string[] {
  const list = daewoonList(saju);
  const map = cfg.subsection_daewoon_index ?? {};
  const lines = [
    "[소제목별 대운 근거 — 규칙 26·28]",
    "원국 묶음 순환 금지. 등급 이름 금지. rating_ko·rating_why_ko만. '당신'·지시문 용어 금지.",
  ];
  const byRating = (rating: string) =>
    list.filter((d) => d.rating === rating).map((d) => String(d.age)).join(", ") || "없음";
  for (let i = 0; i < meta.subsections.length; i++) {
    const n = i + 1;
    const title = meta.subsections[i]!;
    if (n === 1) {
      lines.push(
        `${n}. ${title} — 평생 곡선을 2~3문장으로만 요약. 대운 간지·나이를 나열하지 말 것.`,
      );
      continue;
    }
    if (n === 2) {
      lines.push(
        `${n}. ${title} — 인생 큰 방향만 짧게. 대운 목록·rating 나열 금지.`,
      );
      continue;
    }
    if (n === 12) {
      lines.push(
        `${n}. ${title} — rating_ko 기준 나이 범위만: 힘이 붙는(${byRating("유리")}), 무난한(${byRating("보통")}), 조심할(${byRating("주의")}). 도움·부담 함께(${byRating("혼재")}).`,
      );
      continue;
    }
    if (n === 13) {
      const turns = list.map((d) => String(d.age).split("~")[0]).filter(Boolean).join(", ");
      lines.push(
        `${n}. ${title} — 대운이 바뀌는 나이(${turns})와 그때 달라지는 삶의 장면만. 간지 구조 분석 금지.`,
      );
      continue;
    }
    const idx = map[String(n)];
    if (idx === undefined || !list[idx]) {
      lines.push(`${n}. ${title} — (해당 대운 없음)`);
      continue;
    }
    const d = list[idx]!;
    lines.push(
      `${n}. ${title} — 장면: ${formatDaewoonItem(d)}. 연결: ${patternLinkHint(String(d.ten_god ?? ""), saju)}. rating_why_ko로 이유 1문장.`,
    );
  }
  return lines;
}

function formatDaewoonFull(saju: unknown): string[] {
  const list = daewoonList(saju);
  const lines = ["[대운 전체]", ...list.map((d, i) => `${i + 1}. ${formatDaewoonItem(d)}`)];
  const good = list.filter((d) => d.rating === "유리");
  const caution = list.filter((d) => d.rating === "주의");
  const mixed = list.filter((d) => d.rating === "혼재");
  const normal = list.filter((d) => d.rating === "보통");
  lines.push(
    "",
    `[힘이 붙는 시기] ${good.map((d) => `${d.age} ${d.ganji}`).join(", ") || "없음"}`,
    `[무난한 시기] ${normal.map((d) => `${d.age} ${d.ganji}`).join(", ") || "없음"}`,
    `[조심해서 다뤄야 하는 시기] ${caution.map((d) => `${d.age} ${d.ganji}`).join(", ") || "없음"}`,
    `[도움과 부담이 함께 오는 시기] ${mixed.map((d) => `${d.age} ${d.ganji}`).join(", ") || "없음"}`,
    "본문에는 rating_ko 문구만 쓰고 유리·주의·보통·혼재라는 단어는 쓰지 말 것.",
  );
  return lines;
}

function formatWealth(saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const counts = asRecord(root.ten_god_counts) ?? {};
  const missing = Array.isArray(root.missing_ten_gods) ? root.missing_ten_gods : [];
  const yong = asRecord(root.yongsin);
  const elements = asRecord(root.elements);
  const wealthDw = daewoonList(saju).filter(
    (d) =>
      d.ten_god === "정재" ||
      d.ten_god === "편재" ||
      activatesTextOf(d).some(
          (a) => /재물|실속|돈/.test(String(a)),
        ),
  );
  return [
    "[재물 렌즈 근거]",
    `정재 개수: ${counts.정재 ?? 0}, 편재 개수: ${counts.편재 ?? 0}`,
    `missing_ten_gods: ${JSON.stringify(missing)}`,
    ...patternsNamed(saju, ["무재"]).map((p) => `special_patterns: ${p}`),
    `용신: ${yong?.yongsin ?? "?"} / 오행 목: ${elements?.wood ?? "?"}`,
    `재물 활성 대운(activates_text_ko): ${
      wealthDw.length
        ? wealthDw
            .map(
              (d) =>
                `${d.age} ${d.ganji}(${d.ten_god}, ${d.rating_ko}, ${JSON.stringify(activatesTextOf(d))})`,
            )
            .join("; ")
        : "없음"
    }`,
    "시기 소제목에서는 activates_text_ko 영역을 한 문장 이상 활성화로 명시.",
  ];
}

function formatCareer(saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const gyeok = asRecord(root.gyeokguk);
  const careerDw = daewoonList(saju).filter(
    (d) =>
      Array.isArray(activatesTextOf(d)) &&
      (activatesTextOf(d) as string[]).some(
        (a) => String(a).includes("직장") || String(a).includes("책임") || String(a).includes("경쟁"),
      ),
  );
  return [
    "[직업 렌즈 근거]",
    `격국: ${gyeok?.name ?? "?"} (${gyeok?.basis ?? ""})`,
    `관성 위치: ${tenGodPositions(saju, ["정관", "편관"]).join(", ") || "없음"}`,
    `인성 위치: ${tenGodPositions(saju, ["정인", "편인"]).join(", ") || "없음"}`,
    ...patternsNamed(saju, ["상관견관", "관살혼잡"]).map((p) => p),
    `activates_text_ko 대운: ${
      careerDw
        .map((d) => `${d.age} ${JSON.stringify(activatesTextOf(d))}`)
        .join("; ") || "없음"
    }`,
    "시기 소제목에서는 activates_text_ko 영역을 한 문장 이상 활성화로 명시.",
  ];
}

function relationTextKo(saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const relations = asRecord(root.relations);
  const list = Array.isArray(relations?.list) ? relations!.list : [];
  return list
    .map((r) => asRecord(r))
    .filter((r): r is Record<string, unknown> => !!r && typeof r.text_ko === "string")
    .map((r) => String(r.text_ko));
}

function formatRomance(meta: ChapterMeta, saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const palaces = asRecord(root.palaces);
  const spousePalace = asRecord(palaces?.spouse);
  const day = asRecord(root.pillars)?.day;
  const month = asRecord(root.pillars)?.month;
  const liuqin = asRecord(root.liuqin);
  const spouseStar = liuqin?.["배우자성"];
  const yong = asRecord(root.yongsin);
  const elements = asRecord(root.elements);
  const sinsal = Array.isArray(root.sinsal) ? root.sinsal : [];
  const relKo = relationTextKo(saju);
  const wuWeiKo = relKo.filter((t) => t.includes("오") && t.includes("미") && t.includes("합"));
  const lines = [
    "[연애·결혼 — 소제목별 근거 (관살혼잡 반복 금지)]",
    "배우자궁=일지(palaces.spouse), 배우자성=liuqin.배우자성만. 합충은 relations[].text_ko만.",
    "",
  ];
  const byIndex: Record<number, string> = {
    1: `배우자성 ${JSON.stringify(spouseStar)}; ${patternsNamed(saju, ["관살혼잡"]).join(" / ") || "관살혼잡 없음"}`,
    2: `일간 ${root.day_master}, 월지 ${typeof month === "string" ? month.slice(1) : "?"}, 일지 ${typeof day === "string" ? day.slice(1) : "?"}`,
    3: `정관·편관 성격 차이 — 위치: ${tenGodPositions(saju, ["정관", "편관"]).join(", ") || "없음"}`,
    4: patternsNamed(saju, ["상관견관"]).join(" / ") || "상관견관 없음",
    5: `십성 배치: ${JSON.stringify(root.ten_god_counts)}`,
    6: `일지(배우자궁)만: ${JSON.stringify(spousePalace)}`,
    7: `배우자성만: ${JSON.stringify(spouseStar)}`,
    8: `용신·희신 ${yong?.yongsin}/${yong?.huisin}, 신살 ${sinsal.join(", ") || "없음"}`,
    9: `오행 분포 ${JSON.stringify(elements)}; 합 text_ko: ${wuWeiKo.join(" / ") || relKo.join(" / ") || "없음"}`,
    10: (() => {
      const list = daewoonList(saju);
      const guan = list.filter((d) => {
        const act = Array.isArray(activatesTextOf(d)) ? (activatesTextOf(d) as string[]) : [];
        return (
          d.ten_god === "정관" ||
          d.ten_god === "편관" ||
          act.some((a) => String(a).includes("인연"))
        );
      });
      return `7.10 필수: 관성·인연 활성 대운 ${
        guan.map((d) => `${d.age} ${d.ganji} activates=${JSON.stringify(activatesTextOf(d))}`).join("; ") ||
        "없음"
      }; 전체 대운 ${list.map((d) => `${d.age}(${d.ten_god}/${d.rating_ko})`).join(", ")}. 현재 나이가 어느 대운인지 반드시 명시.`;
    })(),
    11: "앞 소제목 핵심만 3~4문장으로 종합. 새 근거·관살혼잡 재반복 금지.",
  };
  for (let i = 0; i < meta.subsections.length; i++) {
    const n = i + 1;
    lines.push(`${n}. ${meta.subsections[i]} — ${byIndex[n] ?? "주제에 맞는 근거"}`);
  }
  return lines;
}

function formatFamily(meta: ChapterMeta, saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const palaces = asRecord(root.palaces);
  const liuqin = asRecord(root.liuqin);
  const list = daewoonList(saju);
  const lines = [
    "[가족 렌즈 근거]",
    `부모 근거 — palaces.year: ${JSON.stringify(palaces?.year)}`,
    `부모 근거 — palaces.month: ${JSON.stringify(palaces?.month)}`,
    `부성: ${JSON.stringify(liuqin?.부성)}`,
    `모성: ${JSON.stringify(liuqin?.모성)}`,
    `자녀 근거 — palaces.hour: ${JSON.stringify(palaces?.hour)}`,
    `자녀성: ${JSON.stringify(liuqin?.자녀성)}`,
    `대운 activates_text_ko: ${list
      .map((d) => `${d.age} ${JSON.stringify(activatesTextOf(d) ?? [])}`)
      .join("; ")}`,
    "시기(대운·세운) 소제목에서는 activates_text_ko 영역 활성화 문장 1개 이상.",
    "",
    "[소제목 배정]",
  ];
  for (let i = 0; i < meta.subsections.length; i++) {
    const title = meta.subsections[i]!;
    const n = i + 1;
    if (/대운|세운|시기|평생/.test(title)) {
      lines.push(`${n}. ${title} — activates_text_ko + 가족 궁·육친`);
    } else if (/부모|성장|형제/.test(title)) {
      lines.push(`${n}. ${title} — palaces.year·month + liuqin 부성·모성`);
    } else if (/자녀/.test(title)) {
      lines.push(`${n}. ${title} — palaces.hour + liuqin 자녀성`);
    } else {
      lines.push(`${n}. ${title} — 위 가족 근거 중 주제에 맞는 항목`);
    }
  }
  return lines;
}

function formatSocial(saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const sinsal = Array.isArray(root.sinsal) ? root.sinsal : [];
  const guiin = sinsal.filter(
    (s) => typeof s === "string" && (s.includes("귀인") || s === "천을귀인" || s === "천덕귀인"),
  );
  return [
    "[인간관계·귀인 렌즈]",
    `비견·겁재 위치: ${tenGodPositions(saju, ["비견", "겁재"]).join(", ") || "없음"}`,
    `귀인 신살: ${guiin.length ? guiin.join(", ") : sinsal.join(", ") || "없음"}`,
  ];
}

function formatHealth(saju: unknown): string[] {
  const root = asRecord(saju) ?? {};
  const elements = asRecord(root.elements) ?? {};
  const entries = Object.entries(ELEMENT_KO).map(([eng, ko]) => {
    const n = Number(elements[eng] ?? 0);
    return { ko, n };
  });
  const sorted = [...entries].sort((a, b) => b.n - a.n);
  const excess = sorted[0];
  const lack = sorted[sorted.length - 1];
  return [
    "[건강 렌즈 근거]",
    `오행 분포: ${entries.map((e) => `${e.ko}${e.n}`).join(", ")}`,
    `과다: ${excess?.ko ?? "?"}(${excess?.n ?? 0}), 부족: ${lack?.ko ?? "?"}(${lack?.n ?? 0})`,
    `용신/희신/기신: ${JSON.stringify(root.yongsin)}`,
  ];
}

function luckRelationTexts(item: Record<string, unknown>): string {
  const relations = asRecord(item.relations);
  if (!relations) return "없음";
  // 프롬프트 sanitize 후 string[] 이거나, 원본 list[].text_ko
  if (Array.isArray(item.relations) && item.relations.every((x) => typeof x === "string")) {
    return (item.relations as string[]).join(" / ") || "없음";
  }
  const list = Array.isArray(relations.list) ? relations.list : [];
  const texts = list
    .map((r) => asRecord(r))
    .filter((r): r is Record<string, unknown> => !!r && typeof r.text_ko === "string")
    .map((r) => String(r.text_ko));
  return texts.join(" / ") || "없음";
}

function formatSeunDecade(meta: ChapterMeta, saju: unknown): string[] {
  const list = seunList(saju);
  const lines = [
    "[세운 10년 — relations는 text_ko만]",
    ...list.map(
      (s) =>
        `${s.year} ${s.ganji} — 천간십성 ${s.ten_god_stem}, 지지십성 ${s.ten_god_branch}, rating_ko ${s.rating_ko ?? s.rating}, activates_text_ko ${JSON.stringify(s.activates_text_ko ?? [])}, 관계: ${luckRelationTexts(s)}`,
    ),
    "",
    "[소제목]",
  ];
  for (let i = 0; i < meta.subsections.length; i++) {
    lines.push(
      `${i + 1}. ${meta.subsections[i]} — 위 seun_10y 해별 데이터를 인용 (연도·간지·rating_ko·text_ko).`,
    );
  }
  return lines;
}

function formatSeun2027(saju: unknown, withTopics: boolean): string[] {
  const s2027 = seunList(saju).find((s) => s.year === 2027);
  const promptItem = s2027
    ? {
        year: s2027.year,
        ganji: s2027.ganji,
        ten_god_stem: s2027.ten_god_stem,
        ten_god_branch: s2027.ten_god_branch,
        rating: s2027.rating,
        rating_ko: s2027.rating_ko,
        rating_basis: s2027.rating_basis,
        relations: (() => {
          const rel = asRecord(s2027.relations);
          const list = Array.isArray(rel?.list) ? rel!.list : [];
          return list
            .map((r) => asRecord(r)?.text_ko)
            .filter((t): t is string => typeof t === "string");
        })(),
      }
    : null;
  const lines = [
    "[2027 세운 필수 — relations는 text_ko만]",
    promptItem ? JSON.stringify(promptItem, null, 2) : "(seun_10y에 2027 없음)",
  ];
  if (withTopics) {
    const root = asRecord(saju) ?? {};
    lines.push(
      "",
      "[분야 보조 근거]",
      `liuqin: ${JSON.stringify(root.liuqin)}`,
      `palaces: ${JSON.stringify(root.palaces)}`,
      `special_patterns: ${JSON.stringify(root.special_patterns)}`,
      `yongsin: ${JSON.stringify(root.yongsin)}`,
    );
  }
  return lines;
}

function formatWolunMonths(meta: ChapterMeta, saju: unknown): string[] {
  const list = wolunList(saju);
  const lines = [
    "[월별 wolun_2027 근거]",
    "구조: opening 문장(그대로) → 핵심·해야 할 일·피할 일(자연 문장). rating_ko 월당 1회.",
    "근거: 간지·십성·text_ko·activates_text_ko. 원국 월별 반복·세운·'핵심 한 줄'·'당신'·따옴표 인용 금지.",
    "장 제목 바로 아래 절기 안내는 코드가 넣으니 쓰지 말 것.",
    "",
  ];
  for (let i = 0; i < meta.subsections.length; i++) {
    const w = list[i];
    const title = meta.subsections[i]!;
    if (!w) {
      lines.push(`${i + 1}. ${title} — (wolun 없음)`);
      continue;
    }
    const opening =
      typeof w.opening === "string" && w.opening
        ? w.opening
        : `시작 ${w.solar_start} ${w.solar_term ?? ""} ${w.month_ko ?? ""}`;
    const act = Array.isArray(w.activates_text_ko) ? JSON.stringify(w.activates_text_ko) : "[]";
    lines.push(
      `${i + 1}. ${title}`,
      `   opening(첫 문장 그대로): ${opening}`,
      `   간지 ${w.ganji}(${w.ganji_ko ?? ""}), 월이름 ${w.month_ko ?? ""}, 절기 ${w.solar_term ?? ""} ${w.solar_start}${w.solar_start_hm ? ` ${w.solar_start_hm}` : ""}`,
      `   천간십성 ${w.ten_god_stem}, 지지십성 ${w.ten_god_branch}, rating_ko ${w.rating_ko ?? w.rating}`,
      `   activates_text_ko ${act} — 해당 영역 활성화 문장 1개 이상`,
      `   관계 text_ko(따옴표 금지, 녹여 쓰기): ${luckRelationTexts(w)}`,
    );
  }
  return lines;
}

/** 장 본문에서 과다 인용을 검사할 핵심 근거 키워드 */
export function buildTrackedEvidenceKeywords(saju: unknown): string[] {
  const keys: string[] = [];
  const root = asRecord(saju);
  if (!root) return keys;

  if (Array.isArray(root.sinsal)) {
    for (const s of root.sinsal) {
      if (typeof s === "string") pushUnique(keys, s);
    }
  }

  const yong = asRecord(root.yongsin);
  if (yong) {
    if (typeof yong.yongsin === "string") pushUnique(keys, `용신 ${yong.yongsin}`);
    if (typeof yong.huisin === "string") pushUnique(keys, `희신 ${yong.huisin}`);
    if (typeof yong.gisin === "string") pushUnique(keys, `기신 ${yong.gisin}`);
  }

  const pillars = asRecord(root.pillars);
  if (pillars) {
    for (const [pos, label] of [
      ["year", "년지"],
      ["month", "월지"],
      ["day", "일지"],
      ["hour", "시지"],
    ] as const) {
      const ganji = pillars[pos];
      if (typeof ganji === "string" && ganji.length >= 2) {
        pushUnique(keys, `${label} ${ganji[1]}`);
      }
    }
  }

  const gyeok = asRecord(root.gyeokguk);
  if (gyeok && typeof gyeok.name === "string") pushUnique(keys, gyeok.name);

  const tenGods = root.ten_gods;
  if (Array.isArray(tenGods)) {
    for (const raw of tenGods) {
      const tg = asRecord(raw) as TenGodEntry | null;
      if (!tg?.name || tg.name === "일간") continue;
      const pos = String(tg.position ?? "");
      const label =
        tg.stemOrBranch === "branch" ? POS_BRANCH[pos] : POS_STEM[pos];
      if (!label) continue;
      pushUnique(keys, `${label} ${tg.name}`);
    }
  }

  if (Array.isArray(root.special_patterns)) {
    for (const raw of root.special_patterns) {
      const p = asRecord(raw);
      if (p && typeof p.name === "string") pushUnique(keys, p.name);
    }
  }
  pushUnique(keys, "배우자성");
  pushUnique(keys, "배우자궁");
  pushUnique(keys, "재성");

  for (const w of wolunList(saju)) {
    if (typeof w.ganji === "string") pushUnique(keys, w.ganji);
  }

  return keys;
}

const WOLUN_GANJI_RE = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;

/** 장·키워드별 반복 한도 (4·5·7·14 완화) */
export function evidenceMaxForKey(chapter: number, key: string): number {
  const base = chapter === 1 ? 6 : 3;
  if (chapter === 7 && (key === "관살혼잡" || key === "배우자성" || key === "배우자궁")) {
    return 6;
  }
  if (chapter === 5 && (key === "무재" || key === "재성")) {
    return 6;
  }
  if (chapter === 4 && (key === "재성 부재" || key === "관살혼잡" || key === "상관견관")) {
    return 6;
  }
  if (chapter === 14 && WOLUN_GANJI_RE.test(key)) {
    return 6;
  }
  return base;
}

export function countEvidenceOveruse(
  body: string,
  keywords: string[],
  maxPerChapter = 3,
  chapter = 0,
): { key: string; count: number }[] {
  const over: { key: string; count: number }[] = [];
  const sorted = [...keywords].sort((a, b) => b.length - a.length);
  for (const key of sorted) {
    const max = chapter > 0 ? evidenceMaxForKey(chapter, key) : maxPerChapter;
    const count = countOccurrences(body, key);
    if (count > max) over.push({ key, count });
  }
  return over;
}

function countOccurrences(body: string, keyword: string): number {
  if (!keyword) return 0;
  let count = 0;
  let pos = 0;
  while (pos < body.length) {
    const i = body.indexOf(keyword, pos);
    if (i < 0) break;
    count += 1;
    pos = i + keyword.length;
  }
  return count;
}

function splitSubsectionBodies(
  body: string,
  subsections: string[],
): { index: number; title: string; text: string }[] {
  const re = /^###\s+(\d+)\.\s+(.+?)\s*$/gm;
  const headers: { index: number; title: string; start: number; contentStart: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    headers.push({
      index: Number(m[1]),
      title: m[2]!.trim(),
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }
  return subsections.map((title, i) => {
    const n = i + 1;
    const h = headers.find((x) => x.index === n && x.title === title);
    if (!h) return { index: n, title, text: "" };
    const next = headers.find((x) => x.start > h.start);
    const end = next ? next.start : body.length;
    return { index: n, title, text: body.slice(h.contentStart, end) };
  });
}

/**
 * 3·4·11·12·13·14장: 시계열 데이터 미인용 소제목이 있으면 실패.
 */
export function findMissingTimeseriesCitations(
  body: string,
  meta: ChapterMeta,
  saju: unknown,
  evidenceMap: EvidenceMap,
): { index: number; title: string; expected: string }[] {
  const cfg = evidenceMap[String(meta.chapter)];
  if (!cfg?.require_timeseries) return [];

  const sections = splitSubsectionBodies(body, meta.subsections);
  const missing: { index: number; title: string; expected: string }[] = [];

  if (cfg.mode === "daewoon_age_subsections") {
    const list = daewoonList(saju);
    const map = cfg.subsection_daewoon_index ?? {};
    for (const sec of sections) {
      const idx = map[String(sec.index)];
      if (idx === undefined) continue;
      const d = list[idx];
      if (!d) continue;
      const ganji = String(d.ganji ?? "");
      if (ganji && !sec.text.includes(ganji)) {
        missing.push({ index: sec.index, title: sec.title, expected: ganji });
      }
    }
    return missing;
  }

  if (cfg.mode === "daewoon_full") {
    const list = daewoonList(saju);
    const ganjis = list.map((d) => String(d.ganji ?? "")).filter(Boolean);
    for (const sec of sections) {
      const hit = ganjis.some((g) => sec.text.includes(g));
      if (!hit) {
        missing.push({
          index: sec.index,
          title: sec.title,
          expected: "daewoon 간지 중 1개 이상",
        });
      }
    }
    // 유리/주의 소제목 rating 일치
    const good = list.filter((d) => d.rating === "유리").map((d) => String(d.ganji));
    const caution = list.filter((d) => d.rating === "주의").map((d) => String(d.ganji));
    for (const sec of sections) {
      if (sec.title.includes("유리")) {
        for (const g of good) {
          if (!sec.text.includes(g)) {
            missing.push({ index: sec.index, title: sec.title, expected: `유리 대운 ${g}` });
          }
        }
      }
      if (sec.title.includes("주의")) {
        for (const g of caution) {
          if (!sec.text.includes(g)) {
            missing.push({ index: sec.index, title: sec.title, expected: `주의 대운 ${g}` });
          }
        }
      }
    }
    return missing;
  }

  if (cfg.mode === "seun_decade") {
    const list = seunList(saju);
    for (const sec of sections) {
      const hit = list.some(
        (s) =>
          sec.text.includes(String(s.year)) ||
          (typeof s.ganji === "string" && sec.text.includes(s.ganji)),
      );
      if (!hit) {
        missing.push({
          index: sec.index,
          title: sec.title,
          expected: "seun_10y 연도 또는 간지",
        });
      }
    }
    return missing;
  }

  if (cfg.mode === "seun_2027" || cfg.mode === "seun_2027_topics") {
    const s2027 = seunList(saju).find((s) => s.year === 2027);
    const ganji = typeof s2027?.ganji === "string" ? s2027.ganji : "";
    for (const sec of sections) {
      const hit =
        sec.text.includes("2027") ||
        sec.text.includes("정미") ||
        (ganji && sec.text.includes(ganji));
      if (!hit) {
        missing.push({
          index: sec.index,
          title: sec.title,
          expected: ganji ? `2027 또는 ${ganji}` : "2027",
        });
      }
    }
    // 12장 5·7번 소제목: 조심해서 다뤄야 하는 달(월운 rating 주의)을 빠짐없이 언급
    if (meta.chapter === 12 && cfg.mode === "seun_2027") {
      const cautionMonths = wolunList(saju).filter(
        (w) => w.rating === "주의" || (typeof w.rating_ko === "string" && w.rating_ko.startsWith("조심")),
      );
      for (const sec of sections) {
        if (sec.index !== 5 && sec.index !== 7) continue;
        for (const w of cautionMonths) {
          const month = Number(w.month);
          const monthKo = typeof w.month_ko === "string" ? w.month_ko : "";
          const ganjiKo = typeof w.ganji_ko === "string" ? w.ganji_ko : "";
          const hit =
            new RegExp(`(?<![0-9])${month}월`).test(sec.text) ||
            (monthKo && sec.text.includes(monthKo)) ||
            (ganjiKo && sec.text.includes(ganjiKo));
          if (!hit) {
            missing.push({
              index: sec.index,
              title: sec.title,
              expected: `${month}월 ${monthKo}(조심해서 다뤄야 하는 시기)`.trim(),
            });
          }
        }
      }
    }
    return missing;
  }

  if (cfg.mode === "wolun_months") {
    const list = wolunList(saju);
    for (const sec of sections) {
      const w = list[sec.index - 1];
      if (!w) continue;
      const ganji = typeof w.ganji === "string" ? w.ganji : "";
      const ganjiKo = typeof w.ganji_ko === "string" ? w.ganji_ko : "";
      const monthKo = typeof w.month_ko === "string" ? w.month_ko : "";
      const opening = typeof w.opening === "string" ? w.opening : "";
      const hitGanji =
        (ganji && sec.text.includes(ganji)) ||
        (ganjiKo && sec.text.includes(ganjiKo)) ||
        (monthKo && sec.text.includes(monthKo));
      if (!hitGanji) {
        missing.push({
          index: sec.index,
          title: sec.title,
          expected: monthKo || ganjiKo || ganji,
        });
      }
      // 절입 시작 문장(날짜 또는 opening 핵심) 인용
      const startDay = typeof w.solar_start === "string" ? w.solar_start.slice(5) : ""; // MM-DD
      const dayKo = startDay
        ? `${Number(startDay.slice(0, 2))}월 ${Number(startDay.slice(3))}일`
        : "";
      const hitOpen =
        (opening && sec.text.includes(opening.slice(0, Math.min(12, opening.length)))) ||
        (dayKo && sec.text.includes(dayKo)) ||
        (typeof w.solar_term === "string" &&
          w.solar_term &&
          sec.text.includes(String(w.solar_term)));
      if (!hitOpen) {
        missing.push({
          index: sec.index,
          title: sec.title,
          expected: opening || dayKo || String(w.solar_term ?? ""),
        });
      }
    }
    return missing;
  }

  return missing;
}
