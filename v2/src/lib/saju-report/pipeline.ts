import fs from "node:fs";
import path from "node:path";
import {
  buildTrackedEvidenceKeywords,
  countEvidenceOveruse,
  findMissingTimeseriesCitations,
  type EvidenceMap,
} from "./evidenceAssign";
import { autoFixChapterBody } from "./autoFix";
import { adaptSubsectionsForRelationship, fillChapterTemplate } from "./fillTemplate";
import {
  loadChapterTemplate,
  loadChaptersMeta,
  loadEvidenceMapFromPrompts,
  loadGlossary,
  loadSystemPrompt,
} from "./loadPrompts";
import { fetchChapterFromOpenAI, resolveSajuReportModel } from "./openaiChapter";
import {
  assertSajuHasDaewoonRatings,
  checkHasFatal,
  countValidationViolations,
  findBadPositionNotation,
  findBannedPhrases,
  findDisclaimerPhrases,
  findElementNumberLeaks,
  findForeignChars,
  findHardRewriteBanned,
  findHanjaOutsideParens,
  findInventedRelations,
  findAwkwardPhrases,
  findLabelEcho,
  findLatinRuns,
  findRatingNameLeaks,
  parseChapterResponse,
  sentencesWithHardBanned,
  stripForeignChars,
  substituteSoftBanned,
  validateSubsections,
  type ChapterValidationResult,
} from "./parseResponse";
import { injectChapter1YongsinDefinitions } from "./chapter1";
import { findChapter14SeunLeaks, injectChapter14Preamble } from "./chapter14";
import { buildDaewoonTableRows, formatDaewoonTableMarkdown } from "./daewoonTable";
import { findGanjiHanjaMismatches, stripGanjiHanjaConjugationErrors } from "./hanja";
import { resolvePromptsDir } from "./paths";
import type {
  ChapterCallLog,
  ChapterLedger,
  ChapterMeta,
  PipelineOptions,
  PipelineResult,
  TokenUsage,
} from "./types";

/** 리포트 끝 고정 안내문 (AI 호출에 넣지 않음) */
export const REPORT_DISCLAIMER = `## 안내

이 리포트의 건강·투자·법률 관련 내용은 참고용이며, 의학적 진단이나 투자·법률 자문을 대체하지 않습니다. 중요한 결정은 해당 분야 전문가와 상담하시기 바랍니다.
`;

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function selectChapters(all: ChapterMeta[], wanted: number[], hasConcern: boolean): ChapterMeta[] {
  const byNum = new Map(all.map((c) => [c.chapter, c]));
  const selected: ChapterMeta[] = [];
  for (const n of wanted) {
    const meta = byNum.get(n);
    if (!meta) throw new Error(`목차에 없는 장 번호: ${n}`);
    if (meta.conditional && !hasConcern) {
      console.log(`[skip] 제${n}장 (${meta.title}) — 고민 입력 없음`);
      continue;
    }
    selected.push(meta);
  }
  return selected;
}

function validateChapterBody(
  body: string,
  meta: ChapterMeta,
  evidenceKeywords: string[],
  saju: unknown,
  evidenceMap: EvidenceMap,
  relationshipStatus?: string,
): ChapterValidationResult {
  const rules: string[] = [];
  const subsections = adaptSubsectionsForRelationship(
    meta.chapter,
    meta.subsections,
    relationshipStatus,
  );
  const headers = validateSubsections(body, subsections, meta.chapter);
  if (!headers.ok) {
    return { ok: false, reason: headers.reason, rules: ["headers"], fatal: true };
  }

  const foreignChars = findForeignChars(body);
  if (foreignChars.length > 0) {
    rules.push("foreign_chars");
    return {
      ok: false,
      reason: `비허용 문자: ${foreignChars.slice(0, 12).join(" ")}`,
      foreignChars,
      rules,
      fatal: true,
    };
  }

  const hanjaOutside = findHanjaOutsideParens(body);
  if (hanjaOutside.length > 0) {
    rules.push("hanja_outside");
    return {
      ok: false,
      reason: `괄호 밖 한자: ${hanjaOutside.slice(0, 12).join("")}`,
      hanjaOutside,
      rules,
    };
  }

  const ganjiHanjaMismatch = findGanjiHanjaMismatches(body);
  if (ganjiHanjaMismatch.length > 0) {
    rules.push("ganji_hanja_mismatch");
    return {
      ok: false,
      reason: `간지 한자 병기 불일치: ${ganjiHanjaMismatch.slice(0, 8).join(", ")}`,
      ganjiHanjaMismatch,
      rules,
    };
  }

  const latinRuns = findLatinRuns(body);
  if (latinRuns.length > 0) {
    rules.push("latin");
    return {
      ok: false,
      reason: `영문: ${latinRuns.slice(0, 8).join(", ")}`,
      latinRuns,
      rules,
      fatal: true,
    };
  }

  const badPositions = findBadPositionNotation(body);
  if (badPositions.length > 0) {
    rules.push("position_notation");
    return {
      ok: false,
      reason: `위치 표기: ${badPositions.slice(0, 8).join(", ")}`,
      badPositions,
      rules,
      fatal: true,
    };
  }

  const disclaimerHits = findDisclaimerPhrases(body);
  if (meta.chapter === 5 || meta.chapter === 10) {
    if (disclaimerHits.length > 2) {
      rules.push("disclaimer");
      return {
        ok: false,
        reason: `면책 문구 과다(5·10장은 1~2회): ${disclaimerHits.length}회`,
        disclaimer: disclaimerHits,
        rules,
      };
    }
  } else if (disclaimerHits.length > 0) {
    rules.push("disclaimer");
    return {
      ok: false,
      reason: `면책 문구(5·10장 외): ${[...new Set(disclaimerHits)].join(", ")}`,
      disclaimer: disclaimerHits,
      rules,
    };
  }

  const banned = findBannedPhrases(body);
  if (banned.length > 0) {
    rules.push("banned");
    return { ok: false, reason: `금지어: ${banned.join(", ")}`, banned, rules };
  }

  const ratingLeaks = findRatingNameLeaks(body);
  if (ratingLeaks.length > 0) {
    rules.push("rating_name");
    return {
      ok: false,
      reason: `등급 이름 노출: ${ratingLeaks.join(", ")}`,
      ratingLeaks,
      rules,
    };
  }

  const inventedRelations = findInventedRelations(body, saju);
  if (inventedRelations.length > 0) {
    rules.push("invented_relations");
    return {
      ok: false,
      reason: `JSON에 없는 합충형파해: ${inventedRelations.join(", ")}`,
      inventedRelations,
      rules,
    };
  }

  const elementNumbers = findElementNumberLeaks(body);
  if (elementNumbers.length > 0) {
    rules.push("element_number");
    return {
      ok: false,
      reason: `오행+숫자: ${elementNumbers.join(", ")}`,
      elementNumbers,
      rules,
    };
  }

  const awkward = findAwkwardPhrases(body);
  if (awkward.length > 0) {
    rules.push("awkward_phrase");
    return {
      ok: false,
      reason: `어색한 표현: ${awkward.join(", ")}`,
      awkward,
      rules,
    };
  }

  if (meta.chapter !== 14) {
    const labelEcho = findLabelEcho(body, saju);
    if (labelEcho.length > 0) {
      rules.push("label_echo");
      return {
        ok: false,
        reason: `활성 영역 문구 반복: ${labelEcho.join(", ")}`,
        labelEcho,
        rules,
      };
    }
  }

  const overusedEvidence = countEvidenceOveruse(body, evidenceKeywords, 3, meta.chapter);
  if (overusedEvidence.length > 0) {
    rules.push("evidence_overuse");
    const detail = overusedEvidence.map((o) => `${o.key}×${o.count}`).join(", ");
    return {
      ok: false,
      reason: `근거 과다: ${detail}`,
      overusedEvidence,
      rules,
    };
  }

  const missingTimeseries = findMissingTimeseriesCitations(body, meta, saju, evidenceMap);
  if (missingTimeseries.length > 0) {
    rules.push("timeseries");
    const detail = missingTimeseries
      .map((m) => `${m.index}.${m.title}←${m.expected}`)
      .join("; ");
    return {
      ok: false,
      reason: `시계열 미인용: ${detail}`,
      missingTimeseries,
      rules,
    };
  }

  if (meta.chapter === 14) {
    const seunLeaks = findChapter14SeunLeaks(body);
    if (seunLeaks.length > 0) {
      rules.push("seun_leak");
      return {
        ok: false,
        reason: `14장 세운 언급 금지: ${seunLeaks.join(", ")}`,
        seunLeaks,
        rules,
      };
    }
  }

  return { ok: true, rules: [] };
}

function buildRetryHint(check: ChapterValidationResult): string {
  const lines: string[] = ["[재시도 지시]"];
  if (check.hanjaOutside && check.hanjaOutside.length > 0) {
    lines.push(
      `한자는 괄호 안에만 쓰세요. 괄호 밖 한자 금지: ${check.hanjaOutside.slice(0, 12).join("")}`,
    );
  }
  if (check.ganjiHanjaMismatch && check.ganjiHanjaMismatch.length > 0) {
    lines.push(
      `60갑자 한글과 괄호 한자가 맞아야 합니다. 예: 기묘(己卯). 발견: ${check.ganjiHanjaMismatch.slice(0, 8).join(", ")}`,
    );
  }
  if (check.latinRuns && check.latinRuns.length > 0) {
    lines.push(`영문·로마자 금지. 발견된 표기: ${check.latinRuns.slice(0, 8).join(", ")}`);
  }
  if (check.disclaimer && check.disclaimer.length > 0) {
    lines.push(
      `"참고용"·"전문가" 면책은 5·10장에서만 1~2회 허용. 이번 장 위반을 고치세요.`,
    );
  }
  if (check.badPositions && check.badPositions.length > 0) {
    lines.push(
      `위치 표기: 연주·연지·연간 금지. 12운성은 시지/시주에만. 년지+두글자간지 금지. 발견: ${check.badPositions.slice(0, 8).join(", ")}`,
    );
  }
  if (check.banned && check.banned.length > 0) {
    lines.push(`다음 표현 사용 금지: ${check.banned.join(", ")}`);
  }
  if (check.ratingLeaks && check.ratingLeaks.length > 0) {
    lines.push(
      `등급 이름(유리·주의·보통·혼재, "~한 흐름")과 "등급", "~로 분류" 같은 판정 체계 설명 금지. rating_ko 문구만 쓰세요. 발견: ${check.ratingLeaks.join(", ")}`,
    );
  }
  if (check.inventedRelations && check.inventedRelations.length > 0) {
    lines.push(
      `JSON에 없는 관계를 쓰지 말고 text_ko만 사용. 금지된 표기: ${check.inventedRelations.join(", ")}`,
    );
  }
  if (check.elementNumbers && check.elementNumbers.length > 0) {
    lines.push(
      `"목 4", "금 33"처럼 오행 이름 뒤 숫자를 쓰지 말고 "목 기운이 가장 적은 편"처럼 풀어 쓰세요. 발견: ${check.elementNumbers.join(", ")}`,
    );
  }
  if (check.awkward && check.awkward.length > 0) {
    lines.push(
      `어색한 표현을 고치세요. "이미 강한 ~"은 기신 오행("이미 강한 금 기운")에만 쓰고, 같은 동사를 되풀이하는 구절("남는 결과를 남기는")은 다른 말로 바꾸세요. 발견: ${check.awkward.join(", ")}`,
    );
  }
  if (check.labelEcho && check.labelEcho.length > 0) {
    lines.push(
      `activates_text_ko 문구를 같은 장에서 3번 이상 그대로 읽었습니다. 최대 2번까지만 그대로 쓰고 나머지는 장면·행동으로 풀어 쓰세요. 발견: ${check.labelEcho.join(", ")}`,
    );
  }
  if (check.seunLeaks && check.seunLeaks.length > 0) {
    lines.push(
      `14장에서는 2026·2027 세운(병오년·정미년)을 쓰지 마세요. 월운 간지와 원국 관계만 다루세요. 발견: ${check.seunLeaks.join(", ")}`,
    );
  }
  if (check.overusedEvidence && check.overusedEvidence.length > 0) {
    for (const { key, count } of check.overusedEvidence) {
      lines.push(
        `${key}는 이미 ${count}회 사용됨. 해당 소제목들을 다른 근거(십성 배치, 12운성, 오행 수치, 합, 격국 등)로 바꿀 것`,
      );
    }
  }
  if (check.missingTimeseries && check.missingTimeseries.length > 0) {
    for (const m of check.missingTimeseries) {
      lines.push(
        `소제목 ${m.index}. ${m.title}에 시계열 근거 "${m.expected}"를 본문에 명시할 것. 원국 묶음으로 대체하지 말 것.`,
      );
    }
  }
  if (check.foreignChars && check.foreignChars.length > 0) {
    lines.push(
      `한글·한자(CJK)·영문·숫자·일반 문장부호만 사용하세요. 데바나가리·키릴·태국·미얀마 문자 절대 금지. 발견된 문자: ${check.foreignChars.slice(0, 8).join(" ")}`,
    );
  }
  if (lines.length === 1) {
    lines.push(
      "목차의 소제목 번호·문구를 그대로 쓰고, ## 장 제목은 한 번만 쓰며, 종합·요약·맺음말 등 추가 소제목을 넣지 마세요.",
    );
  }
  return `\n\n${lines.join("\n")}`;
}

/** 시계열 relations → text_ko 문자열 배열만 */
function relationsTextKoOnly(relations: unknown): string[] {
  if (!relations || typeof relations !== "object") return [];
  const list = (relations as { list?: unknown }).list;
  if (!Array.isArray(list)) return [];
  return list
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const t = (raw as { text_ko?: unknown }).text_ko;
      return typeof t === "string" && t.trim() ? t : null;
    })
    .filter((t): t is string => !!t);
}

function stripTimeseriesRelationsToTextKo(root: Record<string, unknown>) {
  const patch = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      if ("relations" in item) {
        item.relations = relationsTextKoOnly(item.relations);
      }
      // 시기 데이터: activates_ko 제거, activates_text_ko만
      delete item.activates_ko;
      // rating / rating_basis는 독자 문구(rating_ko·rating_why_ko)만 남긴다
      if (typeof item.rating_ko === "string") delete item.rating;
      if (typeof item.rating_why_ko === "string") delete item.rating_basis;
    }
  };
  const daewoon = root.daewoon;
  if (daewoon && typeof daewoon === "object") {
    patch((daewoon as { list?: unknown }).list);
  }
  patch(root.seun_10y);
  patch(root.wolun_2027);
}

/**
 * 프롬프트용 JSON 정리 (토큰 절약).
 * - 사주팔자(pillars) 제거 — 화면/표로만 보여 줌
 * - 아군/적군 → 독자용 말
 * - 시계열: relations는 text_ko만, activates_text_ko·rating_ko만
 */
export function sanitizeSajuForPrompt(saju: unknown, chapter?: number): unknown {
  const cloned = JSON.parse(JSON.stringify(saju)) as Record<string, unknown>;
  delete cloned.pillars;
  const strength = cloned.strength as { basis?: string } | undefined;
  if (strength && typeof strength.basis === "string") {
    strength.basis = strength.basis
      .replace(/아군/g, "일간을 돕는 힘")
      .replace(/적군/g, "일간을 누르는 힘");
  }
  // 모든 장에서 시계열 토큰 절약 (1~2장도 activates_ko·rating 중복 불필요)
  stripTimeseriesRelationsToTextKo(cloned);
  if (chapter === 1 || chapter === 2) {
    // 1~2장은 대운·세운·월운 본문 근거로 거의 안 씀 → 통째로 제외
    delete cloned.daewoon;
    delete cloned.seun_10y;
    delete cloned.wolun_2027;
  }
  return cloned;
}

function onlySalvageableRules(check: ChapterValidationResult): boolean {
  const rules = new Set(check.rules ?? []);
  const allowed = new Set(["banned", "foreign_chars"]);
  for (const r of rules) {
    if (!allowed.has(r)) return false;
  }
  return rules.size > 0;
}

async function rewriteHardBannedSentences(
  body: string,
  fetchChapter: (args: {
    system: string;
    user: string;
    model: string;
  }) => Promise<{ text: string; usage: TokenUsage }>,
  model: string,
): Promise<{ body: string; usage: TokenUsage }> {
  const targets = sentencesWithHardBanned(body);
  if (targets.length === 0) {
    return { body, usage: { inputTokens: 0, outputTokens: 0 } };
  }
  const { text, usage } = await fetchChapter({
    system:
      "당신은 한국어 문장 교정기입니다. 입력 문장에서 판정·데이터·아군·적군 단어를 빼고 같은 뜻을 자연스러운 존댓말로 다시 씁니다. 다른 설명 없이 고친 문장만 같은 개수·같은 순서로 줄바꿈해 출력합니다.",
    user: targets.join("\n"),
    model,
  });
  const rewritten = text
    .trim()
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  let out = body;
  const n = Math.min(targets.length, rewritten.length);
  for (let i = 0; i < n; i++) {
    out = out.replace(targets[i]!, rewritten[i]!);
  }
  return { body: out, usage };
}

/**
 * 최종 시도: 금지어 코드 치환 → 하드 금지어 문장 재작성 → 비허용 문자 제거.
 * 그 외 규칙 위반이면 null.
 */
async function salvageChapterBody(
  body: string,
  check: ChapterValidationResult,
  meta: ChapterMeta,
  evidenceKeywords: string[],
  saju: unknown,
  evidenceMap: EvidenceMap,
  fetchChapter: (args: {
    system: string;
    user: string;
    model: string;
  }) => Promise<{ text: string; usage: TokenUsage }>,
  model: string,
  relationshipStatus?: string,
): Promise<{ body: string; check: ChapterValidationResult; usage: TokenUsage } | null> {
  if (!onlySalvageableRules(check) && !(check.foreignChars?.length || check.banned?.length)) {
    return null;
  }

  let next = body;
  let usage: TokenUsage = { inputTokens: 0, outputTokens: 0 };

  if (check.foreignChars && check.foreignChars.length > 0) {
    next = stripForeignChars(next);
  }

  if (check.banned && check.banned.length > 0) {
    next = substituteSoftBanned(next);
    const hard = findHardRewriteBanned(next);
    if (hard.length > 0) {
      const rewritten = await rewriteHardBannedSentences(next, fetchChapter, model);
      next = rewritten.body;
      usage = {
        inputTokens: usage.inputTokens + rewritten.usage.inputTokens,
        outputTokens: usage.outputTokens + rewritten.usage.outputTokens,
      };
    }
  }

  const recheck = validateChapterBody(
    next,
    meta,
    evidenceKeywords,
    saju,
    evidenceMap,
    relationshipStatus,
  );
  return { body: next, check: recheck, usage };
}

function finalizeChapterBody(chapter: number, body: string): string {
  // 일상어 오삽입은 한자만 제거하고, 매핑 불일치는 검증에서 재생성한다.
  const stripped = stripGanjiHanjaConjugationErrors(body);
  if (chapter === 1) return injectChapter1YongsinDefinitions(stripped);
  if (chapter === 14) return injectChapter14Preamble(stripped);
  return stripped;
}

function assembleReportMd(
  glossary: string,
  bodies: { chapter: number; title: string; body: string }[],
  saju?: unknown,
): string {
  const table = formatDaewoonTableMarkdown(buildDaewoonTableRows(saju));
  const chapters = bodies.map((b) => b.body.trim()).join("\n\n---\n\n");
  const head = table ? `${table}\n---\n\n` : "";
  return `${head}${chapters}\n\n---\n\n${REPORT_DISCLAIMER.trim()}\n\n---\n\n${glossary.trim()}\n`;
}

type ProgressChapter = {
  chapter: number;
  status: "pending" | "running" | "ok" | "adopted" | "failed";
  attempt?: number;
  model?: string;
  rules?: string[];
};

function writeProgress(
  outDir: string,
  glossary: string,
  ledger: ChapterLedger[],
  bodies: { chapter: number; title: string; body: string }[],
  progress?: ProgressChapter[],
  saju?: unknown,
): string {
  const reportFile = path.join(outDir, "report.md");
  fs.writeFileSync(reportFile, assembleReportMd(glossary, bodies, saju), "utf8");
  fs.writeFileSync(path.join(outDir, "ledger.json"), JSON.stringify(ledger, null, 2) + "\n", "utf8");
  if (progress) {
    fs.writeFileSync(
      path.join(outDir, "progress.json"),
      JSON.stringify({ updatedAt: new Date().toISOString(), chapters: progress }, null, 2) + "\n",
      "utf8",
    );
  }
  return reportFile;
}

const ESCALATE_MODEL = "gpt-5.4";
const PARALLEL_GROUPS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8, 9, 10],
  [11, 12, 13, 14],
  [15],
] as const;

function sentencesWithFatalIssues(body: string, check: ChapterValidationResult): string[] {
  const parts = body.split(/(?<=[.。!?？\n])/).map((p) => p.trim()).filter(Boolean);
  const hits: string[] = [];
  for (const p of parts) {
    if (check.latinRuns?.some((w) => p.includes(w))) hits.push(p);
    else if (check.foreignChars?.some((ch) => p.includes(ch))) hits.push(p);
    else if (check.badPositions?.some((w) => p.includes(w))) hits.push(p);
  }
  return hits;
}

async function rewriteFatalSentences(
  body: string,
  check: ChapterValidationResult,
  fetchChapter: (args: {
    system: string;
    user: string;
    model: string;
  }) => Promise<{ text: string; usage: TokenUsage }>,
  model: string,
): Promise<{ body: string; usage: TokenUsage }> {
  const targets = sentencesWithFatalIssues(body, check);
  if (targets.length === 0) {
    return { body, usage: { inputTokens: 0, outputTokens: 0 } };
  }
  const { text, usage } = await fetchChapter({
    system:
      "당신은 한국어 문장 교정기입니다. 입력 문장에서 영문·내부 키워드(rating, activates, text_ko 등)·깨진 문자·연주/연지·잘못된 위치 표기를 빼고 같은 뜻을 자연스러운 존댓말로 다시 씁니다. 다른 설명 없이 고친 문장만 같은 개수·같은 순서로 줄바꿈해 출력합니다.",
    user: targets.join("\n"),
    model,
  });
  const rewritten = text
    .trim()
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  let out = body;
  const n = Math.min(targets.length, rewritten.length);
  for (let i = 0; i < n; i++) {
    out = out.replace(targets[i]!, rewritten[i]!);
  }
  return { body: out, usage };
}

function printLogSummary(logs: ChapterCallLog[]) {
  const byModel = new Map<string, { in: number; out: number; n: number }>();
  const byRule = new Map<string, number>();
  for (const l of logs) {
    const m = byModel.get(l.model) ?? { in: 0, out: 0, n: 0 };
    m.in += l.inputTokens;
    m.out += l.outputTokens;
    m.n += 1;
    byModel.set(l.model, m);
    for (const r of l.violations ?? []) {
      byRule.set(r, (byRule.get(r) ?? 0) + 1);
    }
  }
  console.log(
    `[summary] attempts=${logs.length} models=${[...byModel.entries()]
      .map(([k, v]) => `${k}(n=${v.n},in=${v.in},out=${v.out})`)
      .join("; ")} rules=${[...byRule.entries()].map(([k, v]) => `${k}×${v}`).join(",") || "none"}`,
  );
}

type AttemptCandidate = {
  body: string;
  ledger: ChapterLedger;
  check: ChapterValidationResult;
  attempt: number;
  usage: { inputTokens: number; outputTokens: number };
  ms: number;
};

type GenCtx = {
  system: string;
  template: string;
  glossary: string;
  evidenceMap: EvidenceMap;
  evidenceKeywords: string[];
  saju: unknown;
  user: PipelineOptions["user"];
  outDir: string;
  chaptersDir: string;
  maxAttempts: number;
  serverlessSafe: boolean;
  /** 이 시각(ms epoch) 안에 끝내야 한다. 시도별 OpenAI 타임아웃을 남은 시간으로 줄이고, 시간이 모자라면 재시도하지 않는다. */
  deadlineAt?: number;
  baseModel: string;
  fetchChapter: (args: {
    system: string;
    user: string;
    model: string;
    timeoutMs?: number;
  }) => Promise<{ text: string; usage: TokenUsage }>;
  progress: ProgressChapter[];
};

/** 남은 시간이 이보다 적으면 재시도 attempt를 시작하지 않는다(장 하나가 보통 60~120초). */
const MIN_RETRY_WINDOW_MS = 100_000;

function pickBestCandidate(candidates: AttemptCandidate[]): AttemptCandidate | null {
  if (candidates.length === 0) return null;
  const nonFatal = candidates.filter((c) => !checkHasFatal(c.check));
  const pool = nonFatal.length > 0 ? nonFatal : candidates;
  return [...pool].sort(
    (a, b) =>
      countValidationViolations(a.check) - countValidationViolations(b.check) || b.attempt - a.attempt,
  )[0]!;
}

async function generateOneChapter(
  meta: ChapterMeta,
  ctx: GenCtx,
  groupLedger: ChapterLedger[],
  logs: ChapterCallLog[],
  bodies: { chapter: number; title: string; body: string }[],
  chapterFiles: string[],
  sharedLedger: ChapterLedger[],
): Promise<number> {
  let violationTotal = 0;
  if (meta.chapter > 4) assertSajuHasDaewoonRatings(ctx.saju);

  const sajuJson = JSON.stringify(sanitizeSajuForPrompt(ctx.saju, meta.chapter), null, 2);
  const userPrompt = fillChapterTemplate(ctx.template, {
    meta,
    sajuJson,
    saju: ctx.saju,
    user: ctx.user,
    ledger: groupLedger,
    evidenceMap: ctx.evidenceMap,
  });

  const prog = ctx.progress.find((p) => p.chapter === meta.chapter);
  if (prog) prog.status = "running";

  let attempt = 0;
  let lastError: unknown;
  let success = false;
  let lastCheck: ChapterValidationResult | null = null;
  const candidates: AttemptCandidate[] = [];
  let useModel = ctx.baseModel;

  const saveOk = (body: string, led: ChapterLedger, status: ProgressChapter["status"]) => {
    const finalBody = finalizeChapterBody(meta.chapter, body);
    const filePath = path.join(ctx.chaptersDir, `${meta.chapter}.md`);
    fs.writeFileSync(filePath, finalBody + "\n", "utf8");
    chapterFiles.push(filePath);
    bodies.push({ chapter: meta.chapter, title: meta.title, body: finalBody });
    groupLedger.push(led);
    if (groupLedger !== sharedLedger) sharedLedger.push(led);
    if (prog) {
      prog.status = status;
      prog.model = useModel;
    }
    writeProgress(ctx.outDir, ctx.glossary, sharedLedger, bodies, ctx.progress, ctx.saju);
  };

  while (attempt < ctx.maxAttempts && !success) {
    attempt += 1;
    const started = Date.now();
    if (attempt > 1 && ctx.deadlineAt !== undefined && ctx.deadlineAt - started < MIN_RETRY_WINDOW_MS) {
      // 시간 예산 부족: 새 시도를 시작하면 함수 제한에 걸려 저장도 못 한다. 가진 후보로 마무리하거나 다음 호출로 넘긴다.
      const best = pickBestCandidate(candidates);
      if (best && !checkHasFatal(best.check)) {
        console.log(
          `[adopt] 제${meta.chapter}장 시간 예산 부족(${Math.max(0, ctx.deadlineAt - started)}ms) → 최소 위반본 채택 attempt=${best.attempt}`,
        );
        if (logs.length > 0) logs[logs.length - 1]!.adoptedDespiteViolations = true;
        saveOk(best.body, best.ledger, "adopted");
        success = true;
        break;
      }
      if (prog) prog.status = "failed";
      throw new Error(`시간 예산 소진: 제${meta.chapter}장 재시도 불가 (남은 ${Math.max(0, ctx.deadlineAt - started)}ms)`);
    }
    try {
      let prompt = userPrompt;
      if (attempt > 1) {
        prompt += buildRetryHint(lastCheck ?? { ok: false, reason: "검증 실패" });
      }

      console.log(
        `[gen] 제${meta.chapter}장 ${meta.title} (시도 ${attempt}/${ctx.maxAttempts}, model=${useModel})…`,
      );
      const { text, usage } = await ctx.fetchChapter({
        system: ctx.system,
        user: prompt,
        model: useModel,
        timeoutMs: ctx.deadlineAt === undefined ? undefined : Math.max(20_000, ctx.deadlineAt - started),
      });
      const ms = Date.now() - started;
      const parsed = parseChapterResponse(text, meta.chapter);
      // 괄호 밖 간지 한자·면책 문장처럼 코드로 고칠 수 있는 위반은 재시도 전에 바로 교정한다.
      parsed.body = autoFixChapterBody(parsed.body, meta.chapter);
      let check = validateChapterBody(
        parsed.body,
        meta,
        ctx.evidenceKeywords,
        ctx.saju,
        ctx.evidenceMap,
        ctx.user.relationshipStatus,
      );
      let finalUsage = usage;
      let finalMs = ms;

      if (!check.ok && attempt >= ctx.maxAttempts && !ctx.serverlessSafe) {
        const salvaged = await salvageChapterBody(
          parsed.body,
          check,
          meta,
          ctx.evidenceKeywords,
          ctx.saju,
          ctx.evidenceMap,
          ctx.fetchChapter,
          useModel,
          ctx.user.relationshipStatus,
        );
        if (salvaged) {
          parsed.body = salvaged.body;
          check = salvaged.check;
          finalUsage = {
            inputTokens: usage.inputTokens + salvaged.usage.inputTokens,
            outputTokens: usage.outputTokens + salvaged.usage.outputTokens,
          };
          if (salvaged.check.ok) {
            console.log(`[salvage] 제${meta.chapter}장 금지어 치환/문장 교정 후 채택`);
          }
        }
      }

      const vCount = countValidationViolations(check);
      const violations = check.rules ?? [];
      candidates.push({
        body: parsed.body,
        ledger: parsed.ledger,
        check,
        attempt,
        usage: finalUsage,
        ms: finalMs,
      });

      logs.push({
        chapter: meta.chapter,
        attempt,
        ms: finalMs,
        inputTokens: finalUsage.inputTokens,
        outputTokens: finalUsage.outputTokens,
        retried: attempt > 1,
        model: useModel,
        violations,
        violationCount: vCount,
      });
      if (prog) {
        prog.attempt = attempt;
        prog.model = useModel;
        prog.rules = violations;
      }
      console.log(
        `[log] chapter=${meta.chapter} attempt=${attempt} model=${useModel} rules=${violations.join(",") || "none"} count=${vCount} ${finalMs}ms in=${finalUsage.inputTokens} out=${finalUsage.outputTokens}` +
          (check.ok ? "" : ` reason=${check.reason}`),
      );
      writeProgress(ctx.outDir, ctx.glossary, sharedLedger, bodies, ctx.progress, ctx.saju);

      if (!check.ok) {
        lastError = new Error(check.reason);
        lastCheck = check;
        violationTotal += vCount;
        if (attempt < ctx.maxAttempts) {
          console.log(`[retry] 제${meta.chapter}장 검증 실패 → 재시도`);
          continue;
        }

        // 재시도 소진: 최소 위반본 채택. 서버리스는 escalate/추가 API 없이 바로 채택해 타임아웃을 피한다.
        const best = pickBestCandidate(candidates);
        if (best && (!checkHasFatal(best.check) || ctx.serverlessSafe)) {
          console.log(
            `[adopt] 제${meta.chapter}장 최소 위반본 채택 (attempt=${best.attempt}, count=${countValidationViolations(best.check)}, rules=${(best.check.rules ?? []).join(",") || "none"}${ctx.serverlessSafe ? ", serverless" : ""})`,
          );
          logs[logs.length - 1]!.adoptedDespiteViolations = true;
          saveOk(best.body, best.ledger, "adopted");
          success = true;
          continue;
        }

        // 치명만 있음 → escalate (서버리스에서는 위 adopt로 이미 처리)
        console.log(`[escalate] 제${meta.chapter}장 치명 위반 → ${ESCALATE_MODEL} 재생성`);
        useModel = ESCALATE_MODEL;
        const escStarted = Date.now();
        const escPrompt =
          userPrompt + buildRetryHint(lastCheck ?? { ok: false, reason: "치명 위반" });
        const esc = await ctx.fetchChapter({
          system: ctx.system,
          user: escPrompt,
          model: useModel,
        });
        const escParsed = parseChapterResponse(esc.text, meta.chapter);
        let escCheck = validateChapterBody(
          escParsed.body,
          meta,
          ctx.evidenceKeywords,
          ctx.saju,
          ctx.evidenceMap,
          ctx.user.relationshipStatus,
        );
        let escUsage = esc.usage;
        const escMs = Date.now() - escStarted;
        if (!escCheck.ok && checkHasFatal(escCheck)) {
          const rw = await rewriteFatalSentences(
            escParsed.body,
            escCheck,
            ctx.fetchChapter,
            useModel,
          );
          escParsed.body = rw.body;
          escUsage = {
            inputTokens: esc.usage.inputTokens + rw.usage.inputTokens,
            outputTokens: esc.usage.outputTokens + rw.usage.outputTokens,
          };
          escCheck = validateChapterBody(
            escParsed.body,
            meta,
            ctx.evidenceKeywords,
            ctx.saju,
            ctx.evidenceMap,
            ctx.user.relationshipStatus,
          );
        }
        logs.push({
          chapter: meta.chapter,
          attempt: attempt + 1,
          ms: escMs,
          inputTokens: escUsage.inputTokens,
          outputTokens: escUsage.outputTokens,
          retried: true,
          model: useModel,
          violations: escCheck.rules ?? [],
          violationCount: countValidationViolations(escCheck),
          fatalBlocked: !escCheck.ok && checkHasFatal(escCheck),
        });
        console.log(
          `[log] chapter=${meta.chapter} attempt=${attempt + 1} model=${useModel} rules=${(escCheck.rules ?? []).join(",") || "none"} count=${countValidationViolations(escCheck)} escalate`,
        );
        if (escCheck.ok || !checkHasFatal(escCheck)) {
          if (!escCheck.ok) logs[logs.length - 1]!.adoptedDespiteViolations = true;
          saveOk(escParsed.body, escParsed.ledger, escCheck.ok ? "ok" : "adopted");
          success = true;
          continue;
        }
        logs[logs.length - 1]!.fatalBlocked = true;
        if (prog) prog.status = "failed";
        writeProgress(ctx.outDir, ctx.glossary, sharedLedger, bodies, ctx.progress, ctx.saju);
        throw new Error(
          `제${meta.chapter}장 치명 위반 미해결: ${(escCheck.rules ?? []).join(",")} — ${escCheck.reason}`,
        );
      }

      saveOk(parsed.body, parsed.ledger, "ok");
      success = true;
    } catch (error) {
      lastError = error;
      const ms = Date.now() - started;
      console.error(`[error] 제${meta.chapter}장 attempt=${attempt} ${ms}ms`, error);
      if (attempt >= ctx.maxAttempts) {
        const nonFatal = candidates.filter((c) => !checkHasFatal(c.check));
        if (nonFatal.length > 0) {
          const best = [...nonFatal].sort(
            (a, b) => countValidationViolations(a.check) - countValidationViolations(b.check),
          )[0]!;
          console.log(`[adopt] 제${meta.chapter}장 오류 후 후보 채택 attempt=${best.attempt}`);
          saveOk(best.body, best.ledger, "adopted");
          success = true;
          break;
        }
        if (prog) prog.status = "failed";
        throw error;
      }
      console.log(`[retry] 제${meta.chapter}장 오류 → 재시도`);
    }
  }

  if (!success) throw lastError;
  return violationTotal;
}

/**
 * 종합사주 리포트 장별 생성 (순차 또는 --parallel 그룹).
 * glossary·끝 안내문은 파일에만 붙이고 AI에는 보내지 않는다.
 */
export async function generateSajuReport(options: PipelineOptions): Promise<PipelineResult> {
  const promptsDir = resolvePromptsDir(options.promptsDir);
  const system = loadSystemPrompt(promptsDir);
  const template = loadChapterTemplate(promptsDir);
  const glossary = loadGlossary(promptsDir);
  const allMeta = loadChaptersMeta(promptsDir);
  const evidenceMap = loadEvidenceMapFromPrompts(promptsDir);
  const hasConcern = Boolean(options.user.concern?.trim());
  const chapters = selectChapters(allMeta, options.chapters, hasConcern);
  const maxAttempts = options.maxAttempts ?? 3;
  const serverlessSafe = Boolean(options.serverlessSafe);

  const outDir = path.resolve(options.outDir);
  const chaptersDir = path.join(outDir, "chapters");
  ensureDir(chaptersDir);

  const evidenceKeywords = buildTrackedEvidenceKeywords(options.saju);
  const model = resolveSajuReportModel(options.model);
  console.log(
    `[config] model=${model}${options.parallel ? " parallel=1-4|5-10|11-14" : ""}${serverlessSafe ? " serverlessSafe=1" : ""}`,
  );
  const fetchChapter = options.fetchChapter ?? ((args) => fetchChapterFromOpenAI({ ...args, model: args.model }));

  const sharedLedger: ChapterLedger[] = [...(options.seedLedger ?? [])];
  const logs: ChapterCallLog[] = [];
  const chapterFiles: string[] = [];
  const bodies: { chapter: number; title: string; body: string }[] = [];
  let violationTotal = 0;
  const progress: ProgressChapter[] = chapters.map((c) => ({
    chapter: c.chapter,
    status: "pending",
  }));

  for (const entry of sharedLedger) {
    const existing = path.join(chaptersDir, `${entry.chapter}.md`);
    if (fs.existsSync(existing)) {
      const meta = allMeta.find((m) => m.chapter === entry.chapter);
      bodies.push({
        chapter: entry.chapter,
        title: meta?.title ?? `제${entry.chapter}장`,
        body: fs.readFileSync(existing, "utf8").trim(),
      });
      chapterFiles.push(existing);
      const p = progress.find((x) => x.chapter === entry.chapter);
      if (p) p.status = "ok";
    }
  }

  const ctx: GenCtx = {
    system,
    template,
    glossary,
    evidenceMap,
    evidenceKeywords,
    saju: options.saju,
    user: options.user,
    outDir,
    chaptersDir,
    maxAttempts,
    serverlessSafe,
    deadlineAt: options.deadlineAt,
    baseModel: model,
    fetchChapter,
    progress,
  };

  const runSequential = async (list: ChapterMeta[], groupLedger: ChapterLedger[]) => {
    for (const meta of list) {
      if (bodies.some((b) => b.chapter === meta.chapter)) continue;
      violationTotal += await generateOneChapter(
        meta,
        ctx,
        groupLedger,
        logs,
        bodies,
        chapterFiles,
        sharedLedger,
      );
    }
  };

  if (options.parallel) {
    const groups = PARALLEL_GROUPS.map((nums) =>
      chapters.filter((c) => (nums as readonly number[]).includes(c.chapter)),
    ).filter((g) => g.length > 0);
    await Promise.all(
      groups.map(async (group) => {
        const groupLedger: ChapterLedger[] = [];
        await runSequential(group, groupLedger);
      }),
    );
    bodies.sort((a, b) => a.chapter - b.chapter);
  } else {
    await runSequential(chapters, sharedLedger);
  }

  // 병렬 합친 뒤 전체 반복 키워드 검사
  const merged = bodies.map((b) => b.body).join("\n\n");
  const overAll = countEvidenceOveruse(merged, evidenceKeywords, 6);
  if (overAll.length > 0) {
    console.log(
      `[warn] global evidence overuse: ${overAll.map((o) => `${o.key}×${o.count}`).join(", ")}`,
    );
  }

  const reportFile = writeProgress(outDir, glossary, sharedLedger, bodies, progress, options.saju);

  const totals = logs.reduce(
    (acc, l) => {
      acc.inputTokens += l.inputTokens;
      acc.outputTokens += l.outputTokens;
      acc.ms += l.ms;
      return acc;
    },
    { inputTokens: 0, outputTokens: 0, ms: 0 },
  );

  printLogSummary(logs);
  console.log(
    `[total] chapters=${bodies.length} inputTokens=${totals.inputTokens} outputTokens=${totals.outputTokens} ms=${totals.ms} violationTotal=${violationTotal}`,
  );

  return { chapterFiles, reportFile, ledger: sharedLedger, logs, totals };
}

/** "1-4" | "1,3,5" | "1-3,5" → 번호 배열 */
export function parseChaptersArg(raw: string): number[] {
  const set = new Set<number>();
  for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      if (a > b) throw new Error(`잘못된 장 범위: ${part}`);
      for (let n = a; n <= b; n++) set.add(n);
      continue;
    }
    const n = Number(part);
    if (!Number.isInteger(n) || n < 1) throw new Error(`잘못된 장 번호: ${part}`);
    set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}
