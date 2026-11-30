import { formatEvidenceAssignment, type EvidenceMap } from "./evidenceAssign";
import type { ChapterLedger, ChapterMeta, UserInfo } from "./types";

function formatSubsections(subsections: string[]): string {
  return subsections.map((title, i) => `${i + 1}. ${title}`).join("\n");
}

const CH13_LOVE_SUBSECTION = "2027년 연애운과 새로운 인연";

/** 13장 4번 소제목만 관계 상태에 맞게 바꾼다. */
export function adaptSubsectionsForRelationship(
  chapter: number,
  subsections: string[],
  relationshipStatus?: string,
): string[] {
  if (chapter !== 13) return subsections;
  return subsections.map((title) => {
    if (title !== CH13_LOVE_SUBSECTION) return title;
    if (relationshipStatus === "coupled" || relationshipStatus === "dating") {
      return "2027년 연애운과 현재 인연";
    }
    if (relationshipStatus === "married") return "2027년 연애운과 부부 관계";
    // solo / single / 미입력 → 기본 제목 유지
    return CH13_LOVE_SUBSECTION;
  });
}

/** 상태(솔로·연애·기혼)마다 다른 서술 전제를 넣는다. */
function relationshipGuide(user: UserInfo, chapter: number): string {
  const label = user.relationshipLabel?.trim();
  const status = user.relationshipStatus?.trim();
  if (!label && !status) return "";
  if (![7, 13, 15].includes(chapter)) return "";

  const lines = [
    "[현재 연애·결혼 상태]",
    label || status || "",
    "",
    "[상태별 서술 전제 — 반드시 지킴]",
  ];

  if (status === "coupled" || status === "dating") {
    lines.push(
      "- 전제: 지금 연애 중이다. 현재 상대·관계를 기준으로 쓴다.",
      "- 금지: 솔로처럼 ‘새로운 인연을 만난다’, ‘아직 만나지 못한 사람’ 중심 서술.",
      "- 초점: 현재 관계의 지속·갈등·신뢰·진전·정리.",
    );
    if (chapter === 13) {
      lines.push("- 4번 소제목은 「2027년 연애운과 현재 인연」이며, 현재 연애의 2027년 흐름만 다룬다.");
    }
  } else if (status === "married") {
    lines.push(
      "- 전제: 기혼·배우자·부부 관계를 기준으로 쓴다.",
      "- 금지: 새 연애 상대를 찾거나 권하는 톤.",
      "- 초점: 부부 호흡, 신뢰, 가정 안에서의 변화.",
    );
    if (chapter === 13) {
      lines.push("- 4번 소제목은 「2027년 연애운과 부부 관계」이며, 부부 관계의 2027년 흐름만 다룬다.");
    }
  } else if (status === "solo" || status === "single") {
    lines.push(
      "- 전제: 지금은 솔로(혼자)이다.",
      "- 허용: 새로운 인연·만남의 시기·장소·흐름을 말해도 된다.",
      "- 금지: 이미 사귀는 사람이 있는 것처럼 쓰지 않는다.",
    );
    if (chapter === 13) {
      lines.push("- 4번 소제목은 「2027년 연애운과 새로운 인연」이며, 새 인연·만남 흐름을 다룬다.");
    }
  } else {
    lines.push(`- 전제: 상태「${label || status}」에 맞춰 쓴다. 다른 상태로 바꿔 쓰지 않는다.`);
  }

  if (chapter === 15) {
    lines.push("- 고민 답도 위 상태 전제를 그대로 따른다. 상태와 다른 연애 처방으로 바꾸지 않는다.");
  }

  return `\n${lines.join("\n")}\n`;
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
  const subsections = adaptSubsectionsForRelationship(
    meta.chapter,
    meta.subsections,
    user.relationshipStatus,
  );

  let out = template;

  out = out.replace(
    /\{\{코드로 계산한 사주 결과:[\s\S]*?\}\}/,
    sajuJson,
  );
  out = out.replace(/\{\{목차에서 해당 장 소제목 붙여넣기\}\}/g, formatSubsections(subsections));
  out = out.replace(
    /\{\{소제목별 우선 근거\}\}/g,
    formatEvidenceAssignment(meta, saju, args.evidenceMap ?? {}),
  );
  out = out.replace(
    /\{\{앞 장들의 JSON\(key_claims, used_metaphors, used_examples, used_evidence\)과 evidence_counts\. 1장이면 "없음"\}\}/g,
    formatLedger(ledger),
  );
  out = out.replace(/\{\{고민 입력 내용\}\}/g, concern);
  out = out.replace(
    /\{\{연애결혼상태\}\}/g,
    user.relationshipLabel?.trim() || user.relationshipStatus?.trim() || "미입력",
  );
  out = out.replace(/\{\{장 제목\}\}/g, meta.title);
  out = out.replace(/\{\{N\}\}/g, String(meta.chapter));

  // 성별: {{}}, 출생: {{}}, 현재 나이: {{}} — 등장 순서로 치환
  const ordered = [user.gender, user.birth, user.age];
  let i = 0;
  out = out.replace(/\{\{\}\}/g, () => ordered[i++] ?? "");

  const guide = relationshipGuide(user, meta.chapter);
  if (guide) out = `${out.trimEnd()}\n${guide}`;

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
