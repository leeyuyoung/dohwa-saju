import { formatEvidenceAssignment, type EvidenceMap } from "./evidenceAssign";
import type { ChapterLedger, ChapterMeta, UserInfo } from "./types";

function formatSubsections(subsections: string[]): string {
  return subsections.map((title, i) => `${i + 1}. ${title}`).join("\n");
}

/** 앞 장 used_evidence를 합산한 근거별 누적 인용 횟수 */
export function accumulateEvidenceCounts(ledger: ChapterLedger[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const entry of ledger) {
    for (const evidence of entry.used_evidence ?? []) {
      const key = evidence.trim();
      if (!key) continue;
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  return counts;
}

function formatLedger(ledger: ChapterLedger[]): string {
  if (ledger.length === 0) return "없음";
  return JSON.stringify(
    {
      chapters: ledger.map((entry) => ({
        chapter: entry.chapter,
        key_claims: entry.key_claims,
        used_metaphors: entry.used_metaphors,
        used_examples: entry.used_examples,
        used_evidence: entry.used_evidence ?? [],
      })),
      evidence_counts: accumulateEvidenceCounts(ledger),
    },
    null,
    2,
  );
}

/**
 * chapter-template.md의 {{ }} 자리를 채운다. 템플릿 문구 자체는 바꾸지 않는다.
 */
export function fillChapterTemplate(
  template: string,
  args: {
    meta: ChapterMeta;
    sajuJson: string;
    saju?: unknown;
    user: UserInfo;
    ledger: ChapterLedger[];
    evidenceMap?: EvidenceMap;
  },
): string {
  const { meta, sajuJson, user, ledger } = args;
  const saju = args.saju ?? (() => {
    try {
      return JSON.parse(sajuJson) as unknown;
    } catch {
      return {};
    }
  })();
  const concern = meta.chapter === 15 ? (user.concern?.trim() || "") : "";

  let out = template;

  out = out.replace(
    /\{\{코드로 계산한 사주 결과:[\s\S]*?\}\}/,
    sajuJson,
  );
  out = out.replace(/\{\{목차에서 해당 장 소제목 붙여넣기\}\}/g, formatSubsections(meta.subsections));
  out = out.replace(
    /\{\{소제목별 우선 근거\}\}/g,
    formatEvidenceAssignment(meta, saju, args.evidenceMap ?? {}),
  );
  out = out.replace(
    /\{\{앞 장들의 JSON\(key_claims, used_metaphors, used_examples, used_evidence\)과 evidence_counts\. 1장이면 "없음"\}\}/g,
    formatLedger(ledger),
  );
  out = out.replace(/\{\{고민 입력 내용\}\}/g, concern);
  out = out.replace(/\{\{장 제목\}\}/g, meta.title);
  out = out.replace(/\{\{N\}\}/g, String(meta.chapter));

  // 성별: {{}}, 출생: {{}}, 현재 나이: {{}} — 등장 순서로 치환
  const ordered = [user.gender, user.birth, user.age];
  let i = 0;
  out = out.replace(/\{\{\}\}/g, () => ordered[i++] ?? "");

  if (meta.chapter >= 2) out = `${out.trimEnd()}\n\n${BRIEF_EVIDENCE_NOTICE}\n`;

  return out;
}

/** 2장 이후: 근거는 짧게, 해석 결과 중심 (규칙 34를 마지막에 한 번 더 강조) */
export const BRIEF_EVIDENCE_NOTICE = `[근거 서술 지침 — 2장 이후]
- 이 장의 본문은 해석 결과(이 사람은 어떻다, 그래서 언제·어떻게 하면 좋다)만 씁니다. 근거는 쓰지 않는 것이 기본이고, 꼭 필요할 때만 소제목당 한 구절입니다.
- [소제목별 우선 근거]와 사주 데이터는 무엇을 말할지 고르는 재료일 뿐, 본문에 옮기지 않습니다. 십성 이름(비견·편관 등), 신살, 격국, 12운성, 합충, 오행 수치("53점" 등)는 쓰지 않고 "책임감이 강해서", "혼자 정리하는 힘이 있어서"처럼 성향과 상황의 말로 바꿉니다.
- 나쁜 예: "일간 경금(庚)이 두 번 드러나고 년간 비견, 월간 겁재가 함께 있어서 바깥에서는 자기 기준이 분명한 사람으로 읽힙니다."
- 좋은 예: "자기 기준이 분명해서 쉽게 밀리지 않는 사람으로 보입니다."
- 시기 소제목(대운·세운·월운)은 해당 간지를 한 번만 쓰고, 곧바로 그 시기에 생기는 일과 대응 행동을 씁니다.
- 줄어든 근거 분량을 일반론으로 채우지 말고, 이 사람에게 맞는 구체적인 장면과 행동 조언으로 채웁니다.`;
