/**
 * 리포트 첫머리 대운 표 — 코드가 삽입. AI 호출·작성에 쓰지 않는다.
 */

import { GANJI_KO_TO_HANJA } from "./hanja";

const STEM_KO: Record<string, string> = {
  甲: "갑",
  乙: "을",
  丙: "병",
  丁: "정",
  戊: "무",
  己: "기",
  庚: "경",
  辛: "신",
  壬: "임",
  癸: "계",
};
const BRANCH_KO: Record<string, string> = {
  子: "자",
  丑: "축",
  寅: "인",
  卯: "묘",
  辰: "진",
  巳: "사",
  午: "오",
  未: "미",
  申: "신",
  酉: "유",
  戌: "술",
  亥: "해",
};

export type DaewoonTableRow = {
  age: string;
  /** 예: 갑신(甲申) */
  ganji: string;
  tenGod: string;
  /** 예: 유리 / 주의 / 보통 / 혼재 */
  rating: string;
};

function ganjiLabel(ganjiHanja: string): string {
  const stem = STEM_KO[ganjiHanja[0] ?? ""] ?? "";
  const branch = BRANCH_KO[ganjiHanja[1] ?? ""] ?? "";
  if (!stem || !branch) return ganjiHanja;
  const ko = `${stem}${branch}`;
  const expected = GANJI_KO_TO_HANJA[ko];
  return expected ? `${ko}(${expected})` : `${ko}(${ganjiHanja})`;
}

/** saju-calc JSON의 daewoon.list에서 표 행을 만든다 (기본 10개). */
export function buildDaewoonTableRows(saju: unknown, limit = 10): DaewoonTableRow[] {
  if (!saju || typeof saju !== "object") return [];
  const list = (saju as { daewoon?: { list?: unknown } }).daewoon?.list;
  if (!Array.isArray(list)) return [];
  const rows: DaewoonTableRow[] = [];
  for (const raw of list) {
    if (rows.length >= limit) break;
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const age = typeof item.age === "string" ? item.age : "";
    const ganjiRaw = typeof item.ganji === "string" ? item.ganji : "";
    const tenGod = typeof item.ten_god === "string" ? item.ten_god : "";
    const rating =
      typeof item.rating === "string"
        ? item.rating
        : typeof item.rating_ko === "string"
          ? item.rating_ko
          : "";
    if (!age || !ganjiRaw) continue;
    rows.push({
      age,
      ganji: ganjiLabel(ganjiRaw),
      tenGod: tenGod || "—",
      rating: rating || "—",
    });
  }
  return rows;
}

/** report.md 첫머리에 넣는 마크다운 표 */
export function formatDaewoonTableMarkdown(rows: DaewoonTableRow[]): string {
  if (rows.length === 0) return "";
  const lines = [
    "## 대운 한눈에 보기",
    "",
    "| 나이 | 간지 | 십성 | 등급 |",
    "| --- | --- | --- | --- |",
    ...rows.map((r) => `| ${r.age} | ${r.ganji} | ${r.tenGod} | ${r.rating} |`),
    "",
  ];
  return lines.join("\n");
}
