export type ChapterMeta = {
  chapter: number;
  title: string;
  subsections: string[];
  conditional?: boolean;
};

export type ChapterLedger = {
  chapter: number;
  key_claims: string[];
  used_metaphors: string[];
  used_examples: string[];
  /** 이 장에서 인용한 원국 근거 (짧은 문자열) */
  used_evidence: string[];
  referenced_to_other_chapters: string[];
};

export type UserInfo = {
  gender: string;
  birth: string;
  age: string;
  concern?: string;
  /** premium: solo | coupled | married (legacy unmarried → solo) */
  relationshipStatus?: string;
  /** 화면 표시용. 예: 연애, 기혼 */
  relationshipLabel?: string;
};

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
};

export type ChapterCallLog = {
  chapter: number;
  attempt: number;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  retried: boolean;
  /** 실제 사용한 모델 */
  model: string;
  /** 위반 규칙명 */
  violations?: string[];
  /** 위반 건수 */
  violationCount?: number;
  /** 재시도 초과 후 최소 위반본 채택 */
  adoptedDespiteViolations?: boolean;
  /** 치명 위반으로 채택 거부 */
  fatalBlocked?: boolean;
};

export type PipelineOptions = {
  saju: unknown;
  user: UserInfo;
  /** 1-based inclusive chapter numbers to generate */
  chapters: number[];
  promptsDir: string;
  outDir: string;
  /** OpenAI model override */
  model?: string;
  /** 이전 장 ledger (재개 시) */
  seedLedger?: ChapterLedger[];
  /** 검증 실패 포함 최대 시도 횟수 (기본 3 = 재시도 최대 2회) */
  maxAttempts?: number;
  /**
   * Vercel 등 짧은 maxDuration 환경.
   * salvage/escalate API를 건너뛰고 재시도 소진 시 최소 위반본을 바로 채택한다.
   */
  serverlessSafe?: boolean;
  /** 이 시각(ms epoch)까지 끝내야 한다. 시도별 타임아웃을 남은 시간으로 줄이고 시간이 모자라면 재시도하지 않는다. */
  deadlineAt?: number;
  /** 1–4 / 5–10 / 11–14 그룹 병렬 */
  parallel?: boolean;
  fetchChapter?: (args: {
    system: string;
    user: string;
    model: string;
    timeoutMs?: number;
  }) => Promise<{ text: string; usage: TokenUsage }>;
};

export type PipelineResult = {
  chapterFiles: string[];
  reportFile: string;
  ledger: ChapterLedger[];
  logs: ChapterCallLog[];
  totals: { inputTokens: number; outputTokens: number; ms: number };
};
