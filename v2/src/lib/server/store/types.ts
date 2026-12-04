import type { ProductId } from "@/lib/constants/newyear";
import type {
  FunnelEvent,
  FunnelStep,
  FunnelStepCount,
  FunnelSummaryOptions,
  FunnelSummaryRange,
} from "@/lib/server/funnel";
import type { AiReportV1 } from "@/lib/server/ai/reportSchema.v1";
import type { AiReportV2 } from "@/lib/server/ai/reportSchema.v2";
import type { AiNewYearReport } from "@/lib/server/ai/reportSchema.newyear";
import type { AiSajuChaptersReport } from "@/lib/server/ai/reportSchema.sajuChapters";
import type { SajuProfile } from "@/lib/saju";
import type { AttributionInput, RelationshipStatus } from "@/lib/validation/analysisInput";

export type StoredAiReport = AiReportV1 | AiReportV2 | AiNewYearReport | AiSajuChaptersReport;
export type Attribution = AttributionInput;

/** 2인 팩에서 결제 전 보관하는 상대 사주 입력. 결제 확정 후 peer analysis로 만들고 비운다. */
export type DuoPartnerInput = {
  name: string;
  gender: "male" | "female";
  calendarType: "solar" | "lunar";
  isLeapMonth: boolean;
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute: number | null;
  birthTimeUnknown: boolean;
  concern?: string | null;
};

export type DuoRole = "primary" | "partner";

/** 유료 리포트 생성 상태. 무료 결과는 만세력 계산만으로 만들어 처음부터 ready다. */
export type AnalysisStatus = "generating" | "ready" | "failed";

/** 분석 1건. 리포트는 결제가 확인된 뒤에만 생성한다. */
export type AnalysisRecord = {
  token: string;
  /** 없으면 기존 도화 리포트. 신년 상품은 profile JSON 안의 표시로 복원한다. */
  product: ProductId;
  status: AnalysisStatus;
  createdAt: number;
  updatedAt: number;
  name: string;
  /** 리포트 링크 발송용. 결제 직전에 받으며, 화면이나 AI 요청에는 쓰지 않는다. */
  email: string | null;
  /** 결제 직전 휴대폰. 결제 요청·안내용. 마케팅 동의 시 수신 채널로도 쓴다. */
  phone: string | null;
  /** 마케팅 수신 동의(선택). null은 결제 전·미응답. */
  marketingOptIn: boolean | null;
  relationshipStatus: RelationshipStatus;
  concern: string | null;
  /** 광고 유입 UTM 첫 터치. 없으면 null. */
  attribution: Attribution | null;
  profile: SajuProfile;
  report: StoredAiReport | null;
  /**
   * report.chapters 길이. 목록 API는 report 본문을 빼므로 이 값으로 진행 장수를 본다.
   * 없으면 0.
   */
  reportChaptersDone?: number;
  /**
   * 유료 리포트 JSON/화면 포맷 버전. 생성 시점에 기록.
   * null은 레거시(미표기)로, 읽을 때 v1으로 취급한다.
   */
  reportVersion: number | null;
  paidAt: number | null;
  /** 리포트 메일 발송 성공 시각. 아직 안 보냈으면 null. */
  emailSentAt: number | null;
  /** 마지막 메일 발송 실패/스킵 사유. 성공하면 null. */
  emailError: string | null;
  /** 유료 리포트 AI 생성 실패 사유(코드·메시지). 성공하면 null. */
  reportError: string | null;
  /** 결제 후 자동 재생성 시도 횟수. 상한 초과 시 크론이 더 이상 돌리지 않는다. */
  reportRetryCount: number;
  /** 자동 재시도 소진 후 운영자 알림 메일 발송 시각. 없으면 null. */
  reportAlertSentAt: number | null;
  /** 리포트 생성 잠금 만료 시각. 이 시각 전이면 다른 요청이 생성을 시작할 수 없다. */
  reportLeaseUntil: number | null;
  /** 잠금을 잡은 실행의 소유 토큰. 저장은 이 토큰이 일치할 때만 반영한다. */
  reportLeaseToken: string | null;
  /** 2인 팩 결제 건이면 true. */
  duoPack: boolean;
  /** 2인 팩일 때 상대(또는 본인) 분석 token. */
  duoPeerToken: string | null;
  /** 2인 팩에서 결제자(본인)=primary, 함께 볼 사람=partner. */
  duoRole: DuoRole | null;
  /** 결제 전 상대 입력. peer 생성 후 null. */
  duoPartner: DuoPartnerInput | null;
};

export type OrderStatus = "pending" | "paid" | "canceled";

/** 결제 시점에 잡은 Meta 클릭·기기 정보. CAPI 매칭용. */
export type OrderMetaClick = {
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  userAgent?: string;
};

/** 결제 시도 1건. 금액은 서버가 정하고, 토스 승인 결과로만 paid가 된다. 환불되면 canceled. */
export type OrderRecord = {
  orderId: string;
  token: string;
  amount: number;
  status: OrderStatus;
  paymentKey: string | null;
  method: string | null;
  createdAt: number;
  updatedAt: number;
  approvedAt: number | null;
  /** 주문 생성 시 브라우저에서 수집. 없으면 null. */
  metaClick: OrderMetaClick | null;
  /**
   * 2인 주문일 때 상대 입력 스냅샷. analysis 행이 이후 solo 체크아웃으로 비워져도
   * 이 주문이 결제되면 peer 생성에 쓴다. 1인 주문은 null.
   */
  duoPartner: DuoPartnerInput | null;
};

export type OrderPatch = Partial<Pick<OrderRecord, "status" | "paymentKey" | "method" | "approvedAt">>;

export type { FunnelEvent, FunnelStep, FunnelStepCount };

export interface AnalysisStore {
  create(record: AnalysisRecord): Promise<void>;
  get(token: string): Promise<AnalysisRecord | null>;
  update(token: string, patch: Partial<Omit<AnalysisRecord, "token" | "createdAt">>): Promise<void>;
  /**
   * 결제됐고 리포트가 덜 만들어진 기록의 생성 잠금(lease)을 잡는다.
   * 잠금이 아직 유효하면(다른 요청이 생성 중이면) null, 잡으면 소유 토큰을 돌려준다.
   */
  claimReportGeneration(token: string, leaseMs: number): Promise<string | null>;
  /**
   * 잠금 소유자일 때만 결과를 저장하고 잠금을 푼다. 잠금을 잃었으면 저장하지 않고 false.
   * (늦게 끝난 중복 실행이 먼저 저장된 장을 덮어쓰지 못하게 한다.)
   */
  saveReportGeneration(
    token: string,
    leaseToken: string,
    patch: Partial<Omit<AnalysisRecord, "token" | "createdAt">>,
  ): Promise<boolean>;
  /** 결제됐고 덜 만들어졌는데 staleMs 넘게 갱신이 없고 잠금도 풀린 건. 워치독용. */
  listStalledReportTokens(staleMs: number, limit: number): Promise<string[]>;
  createOrder(order: OrderRecord): Promise<void>;
  getOrder(orderId: string): Promise<OrderRecord | null>;
  /** 토큰의 가장 최근 결제 완료 주문. 없으면 null. */
  findLatestPaidOrderByToken(token: string): Promise<OrderRecord | null>;
  updateOrder(orderId: string, patch: OrderPatch): Promise<void>;
  /** createdBefore 이전에 만들어지고 끝내 결제되지 않은 주문을 지운다. */
  deleteStalePendingOrders(createdBefore: number): Promise<void>;
  /**
   * createdBefore 이전에 만들어지고 결제되지 않은 분석을 지운다.
   * 개인정보 보관 최소화를 위해 미결제 건만 지운다.
   */
  deleteUnpaidAnalysesBefore(createdBefore: number): Promise<void>;
  /** 개발 서버가 코드 갱신 뒤 옛 저장소 인스턴스를 버리지 않도록 구분한다. */
  readonly storeVersion?: number;
  /** 제출 전체. 관리자 목록용(최신순). */
  listAnalyses(): Promise<AnalysisRecord[]>;
  /**
   * 퍼널 이벤트. 같은 sessionId+step은 한 번만 센다.
   * PII를 넣지 않는다. token은 제출 이후 단계에만 붙일 수 있다.
   */
  trackFunnelEvent(event: FunnelEvent): Promise<void>;
  /** 토큰이 붙은 퍼널 중 가장 최근 session_id. 없으면 null. */
  findFunnelSessionForToken(token: string): Promise<string | null>;
  /** 해당 토큰으로 이미 찍힌 단계가 있는지. */
  hasFunnelStepForToken(step: FunnelStep, token: string): Promise<boolean>;
  /** 단계별 고유 세션 수와 이탈률. range가 있으면 해당 기간만. */
  funnelSummary(range?: FunnelSummaryRange, options?: FunnelSummaryOptions): Promise<FunnelStepCount[]>;
}
