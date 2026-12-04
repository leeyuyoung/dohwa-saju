import "server-only";

import { randomUUID } from "node:crypto";

import { PRODUCT_DOHWA, PRODUCT_NEWYEAR, productOf, type ProductId } from "@/lib/constants/newyear";
import type { FunnelStep } from "@/lib/funnelSteps";
import {
  buildFunnelSummary,
  funnelLabelsForProduct,
  funnelStepsForProduct,
  type FunnelEvent,
  type FunnelSummaryOptions,
  type FunnelSummaryRange,
} from "@/lib/server/funnel";
import type { SajuProfile } from "@/lib/saju";
import type { AnalysisRecord, AnalysisStore, OrderPatch, OrderRecord } from "./types";

/** 컬럼을 추가하지 않는다. 기존 도화 행의 insert 형태를 유지하고, 신년 상품만 profile 안에 표시를 넣는다. */
const PRODUCT_MARKER = "__product";

const TABLE = "analyses";
const ORDER_TABLE = "orders";
const FUNNEL_TABLE = "funnel_events";
const REQUEST_TIMEOUT_MS = 10_000;

type Row = {
  token: string;
  status: AnalysisRecord["status"];
  created_at: string;
  updated_at: string;
  name: string;
  email: string | null;
  phone: string | null;
  marketing_opt_in: boolean | null;
  relationship_status: AnalysisRecord["relationshipStatus"];
  concern: string | null;
  attribution: AnalysisRecord["attribution"];
  profile: AnalysisRecord["profile"];
  report: AnalysisRecord["report"];
  /** generated always — 읽기 전용. insert/update 본문에는 넣지 않는다. */
  report_chapters_done?: number | null;
  report_version: number | null;
  paid_at: string | null;
  email_sent_at: string | null;
  email_error: string | null;
  report_error: string | null;
  report_retry_count: number | null;
  report_alert_sent_at: string | null;
  report_lease_until: string | null;
  report_lease_token: string | null;
  duo_pack: boolean | null;
  duo_peer_token: string | null;
  duo_role: AnalysisRecord["duoRole"];
  duo_partner: AnalysisRecord["duoPartner"];
};

type Patch = Partial<Omit<AnalysisRecord, "token" | "createdAt">>;

type OrderRow = {
  order_id: string;
  token: string;
  amount: number;
  status: OrderRecord["status"];
  payment_key: string | null;
  method: string | null;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  meta_click: OrderRecord["metaClick"];
  duo_partner: OrderRecord["duoPartner"];
};

const toIso = (time: number) => new Date(time).toISOString();

const toOrderRow = (order: OrderRecord): OrderRow => ({
  order_id: order.orderId,
  token: order.token,
  amount: order.amount,
  status: order.status,
  payment_key: order.paymentKey,
  method: order.method,
  created_at: toIso(order.createdAt),
  updated_at: toIso(order.updatedAt),
  approved_at: order.approvedAt === null ? null : toIso(order.approvedAt),
  meta_click: order.metaClick,
  duo_partner: order.duoPartner,
});

const fromOrderRow = (row: OrderRow): OrderRecord => ({
  orderId: row.order_id,
  token: row.token,
  amount: row.amount,
  status: row.status,
  paymentKey: row.payment_key,
  method: row.method,
  createdAt: Date.parse(row.created_at),
  updatedAt: Date.parse(row.updated_at),
  approvedAt: row.approved_at === null ? null : Date.parse(row.approved_at),
  metaClick: row.meta_click ?? null,
  duoPartner: row.duo_partner ?? null,
});

function profileForStorage(record: AnalysisRecord): SajuProfile {
  if (productOf(record) !== PRODUCT_NEWYEAR) return record.profile;
  return { ...record.profile, [PRODUCT_MARKER]: PRODUCT_NEWYEAR } as SajuProfile;
}

function readStoredProfile(profile: SajuProfile): { product: ProductId; profile: SajuProfile } {
  const stored = profile as SajuProfile & { [PRODUCT_MARKER]?: unknown };
  if (stored[PRODUCT_MARKER] !== PRODUCT_NEWYEAR) return { product: "dohwa", profile };
  const rest = { ...stored };
  delete rest[PRODUCT_MARKER];
  return { product: PRODUCT_NEWYEAR, profile: rest };
}

function toRow(record: AnalysisRecord): Row {
  return {
    token: record.token,
    status: record.status,
    created_at: toIso(record.createdAt),
    updated_at: toIso(record.updatedAt),
    name: record.name,
    email: record.email,
    phone: record.phone,
    marketing_opt_in: record.marketingOptIn,
    relationship_status: record.relationshipStatus,
    concern: record.concern,
    attribution: record.attribution,
    profile: profileForStorage(record),
    report: record.report,
    report_version: record.reportVersion,
    paid_at: record.paidAt === null ? null : toIso(record.paidAt),
    email_sent_at: record.emailSentAt === null ? null : toIso(record.emailSentAt),
    email_error: record.emailError,
    report_error: record.reportError,
    report_retry_count: record.reportRetryCount,
    report_alert_sent_at: record.reportAlertSentAt === null ? null : toIso(record.reportAlertSentAt),
    report_lease_until: record.reportLeaseUntil === null ? null : toIso(record.reportLeaseUntil),
    report_lease_token: record.reportLeaseToken,
    duo_pack: record.duoPack,
    duo_peer_token: record.duoPeerToken,
    duo_role: record.duoRole,
    duo_partner: record.duoPartner,
  };
}

function chaptersDoneOf(report: AnalysisRecord["report"], fallback?: number | null) {
  if (typeof fallback === "number" && Number.isFinite(fallback)) return Math.max(0, fallback);
  if (report && typeof report === "object" && Array.isArray((report as { chapters?: unknown }).chapters)) {
    return (report as { chapters: unknown[] }).chapters.length;
  }
  return 0;
}

function fromRow(row: Row): AnalysisRecord {
  const stored = readStoredProfile(row.profile);
  return {
    token: row.token,
    product: stored.product,
    status: row.status,
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
    name: row.name,
    email: row.email,
    phone: row.phone ?? null,
    marketingOptIn: row.marketing_opt_in ?? null,
    relationshipStatus: row.relationship_status,
    concern: row.concern,
    attribution: row.attribution ?? null,
    profile: stored.profile,
    report: row.report,
    reportChaptersDone: chaptersDoneOf(row.report, row.report_chapters_done),
    reportVersion: row.report_version ?? null,
    paidAt: row.paid_at === null ? null : Date.parse(row.paid_at),
    emailSentAt: row.email_sent_at == null ? null : Date.parse(row.email_sent_at),
    emailError: row.email_error ?? null,
    reportError: row.report_error ?? null,
    reportRetryCount: row.report_retry_count ?? 0,
    reportAlertSentAt: row.report_alert_sent_at == null ? null : Date.parse(row.report_alert_sent_at),
    reportLeaseUntil: row.report_lease_until == null ? null : Date.parse(row.report_lease_until),
    reportLeaseToken: row.report_lease_token ?? null,
    duoPack: Boolean(row.duo_pack),
    duoPeerToken: row.duo_peer_token ?? null,
    duoRole: row.duo_role === "primary" || row.duo_role === "partner" ? row.duo_role : null,
    duoPartner: row.duo_partner ?? null,
  };
}

function patchToRow(patch: Patch): Partial<Row> {
  const row: Partial<Row> = { updated_at: toIso(Date.now()) };
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.name !== undefined) row.name = patch.name;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (patch.marketingOptIn !== undefined) row.marketing_opt_in = patch.marketingOptIn;
  if (patch.relationshipStatus !== undefined) row.relationship_status = patch.relationshipStatus;
  if (patch.concern !== undefined) row.concern = patch.concern;
  if (patch.attribution !== undefined) row.attribution = patch.attribution;
  if (patch.profile !== undefined) row.profile = patch.profile;
  if (patch.report !== undefined) row.report = patch.report;
  if (patch.reportVersion !== undefined) row.report_version = patch.reportVersion;
  if (patch.paidAt !== undefined) row.paid_at = patch.paidAt === null ? null : toIso(patch.paidAt);
  if (patch.emailSentAt !== undefined) row.email_sent_at = patch.emailSentAt === null ? null : toIso(patch.emailSentAt);
  if (patch.emailError !== undefined) row.email_error = patch.emailError;
  if (patch.reportError !== undefined) row.report_error = patch.reportError;
  if (patch.reportRetryCount !== undefined) row.report_retry_count = patch.reportRetryCount;
  if (patch.reportAlertSentAt !== undefined) {
    row.report_alert_sent_at = patch.reportAlertSentAt === null ? null : toIso(patch.reportAlertSentAt);
  }
  if (patch.reportLeaseUntil !== undefined) {
    row.report_lease_until = patch.reportLeaseUntil === null ? null : toIso(patch.reportLeaseUntil);
  }
  if (patch.reportLeaseToken !== undefined) row.report_lease_token = patch.reportLeaseToken;
  if (patch.duoPack !== undefined) row.duo_pack = patch.duoPack;
  if (patch.duoPeerToken !== undefined) row.duo_peer_token = patch.duoPeerToken;
  if (patch.duoRole !== undefined) row.duo_role = patch.duoRole;
  if (patch.duoPartner !== undefined) row.duo_partner = patch.duoPartner;
  return row;
}

export class SupabaseStoreError extends Error {
  constructor(message: string) {
    super(`[supabase-store] ${message}`);
    this.name = "SupabaseStoreError";
  }
}

/** Supabase(PostgREST)에 Secret key로 접근하는 저장소. 서버에서만 쓴다. */
export class SupabaseAnalysisStore implements AnalysisStore {
  readonly storeVersion = 4;
  constructor(
    private readonly url: string,
    private readonly secretKey: string,
  ) {}

  private async request(path: string, init: RequestInit & { prefer?: string }) {
    const headers: Record<string, string> = {
      apikey: this.secretKey,
      Authorization: `Bearer ${this.secretKey}`,
      "Content-Type": "application/json",
    };
    if (init.prefer) headers.Prefer = init.prefer;
    let response: Response;
    try {
      response = await fetch(`${this.url}/rest/v1/${path}`, {
        ...init,
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new SupabaseStoreError(`network ${String(error)}`);
    }
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new SupabaseStoreError(`HTTP ${response.status} ${body.slice(0, 200)}`);
    }
    return response;
  }

  async create(record: AnalysisRecord) {
    await this.request(TABLE, { method: "POST", body: JSON.stringify(toRow(record)), prefer: "return=minimal" });
  }

  async get(token: string) {
    const response = await this.request(`${TABLE}?token=eq.${encodeURIComponent(token)}&select=*&limit=1`, {
      method: "GET",
    });
    const rows = (await response.json()) as Row[];
    return rows[0] ? fromRow(rows[0]) : null;
  }

  async update(token: string, patch: Patch) {
    let storedPatch = patch;
    if (patch.profile) {
      const current = await this.get(token);
      if (current && productOf(current) === PRODUCT_NEWYEAR) {
        storedPatch = {
          ...patch,
          profile: profileForStorage({ ...current, profile: patch.profile, product: PRODUCT_NEWYEAR }),
        };
      }
    }
    await this.request(`${TABLE}?token=eq.${encodeURIComponent(token)}`, {
      method: "PATCH",
      body: JSON.stringify(patchToRow(storedPatch)),
      prefer: "return=minimal",
    });
  }

  async claimReportGeneration(token: string, leaseMs: number) {
    const record = await this.get(token);
    if (!record || record.paidAt === null) return null;
    const { canClaimReportGeneration, LEGACY_GENERATING_STALE_MS } = await import("@/lib/server/analysisClaim");
    const now = Date.now();
    if (!canClaimReportGeneration(record, now)) return null;
    const leaseToken = randomUUID();
    // 한 번의 조건부 UPDATE로 잡는다. 동시에 들어온 다른 요청은 0행이라 실패한다.
    const claimable =
      `(status.neq.generating,` +
      `report_lease_until.lte."${toIso(now)}",` +
      `and(report_lease_until.is.null,updated_at.lt."${toIso(now - LEGACY_GENERATING_STALE_MS)}"))`;
    const filters = [
      `token=eq.${encodeURIComponent(token)}`,
      "paid_at=not.is.null",
      `or=${encodeURIComponent(claimable)}`,
      "select=token",
    ].join("&");
    const response = await this.request(`${TABLE}?${filters}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "generating",
        updated_at: toIso(now),
        report_error: null,
        report_lease_until: toIso(now + leaseMs),
        report_lease_token: leaseToken,
      }),
      prefer: "return=representation",
    });
    const rows = (await response.json()) as { token: string }[];
    return rows.length > 0 ? leaseToken : null;
  }

  async saveReportGeneration(token: string, leaseToken: string, patch: Patch) {
    const row = patchToRow(patch);
    // 잠금을 푼다: 만료 시각을 과거로 돌리고 소유 토큰을 비운다.
    row.report_lease_until = toIso(Date.now() - 1_000);
    row.report_lease_token = null;
    const filters = [
      `token=eq.${encodeURIComponent(token)}`,
      `report_lease_token=eq.${encodeURIComponent(leaseToken)}`,
      "select=token",
    ].join("&");
    const response = await this.request(`${TABLE}?${filters}`, {
      method: "PATCH",
      body: JSON.stringify(row),
      prefer: "return=representation",
    });
    const rows = (await response.json()) as { token: string }[];
    return rows.length > 0;
  }

  async listStalledReportTokens(staleMs: number, limit: number) {
    const now = Date.now();
    const filters = [
      "status=eq.generating",
      "paid_at=not.is.null",
      `updated_at=lt.${encodeURIComponent(toIso(now - staleMs))}`,
      `or=${encodeURIComponent(`(report_lease_until.is.null,report_lease_until.lte."${toIso(now)}")`)}`,
      "select=token",
      "order=updated_at.asc",
      `limit=${Math.max(1, Math.min(limit, 50))}`,
    ].join("&");
    const response = await this.request(`${TABLE}?${filters}`, { method: "GET" });
    const rows = (await response.json()) as { token: string }[];
    return rows.map((r) => r.token);
  }

  async createOrder(order: OrderRecord) {
    await this.request(ORDER_TABLE, { method: "POST", body: JSON.stringify(toOrderRow(order)), prefer: "return=minimal" });
  }

  async getOrder(orderId: string) {
    const response = await this.request(
      `${ORDER_TABLE}?order_id=eq.${encodeURIComponent(orderId)}&select=*&limit=1`,
      { method: "GET" },
    );
    const rows = (await response.json()) as OrderRow[];
    return rows[0] ? fromOrderRow(rows[0]) : null;
  }

  async findLatestPaidOrderByToken(token: string) {
    const response = await this.request(
      `${ORDER_TABLE}?token=eq.${encodeURIComponent(token)}&status=eq.paid&select=*&order=approved_at.desc.nullslast,created_at.desc&limit=1`,
      { method: "GET" },
    );
    const rows = (await response.json()) as OrderRow[];
    return rows[0] ? fromOrderRow(rows[0]) : null;
  }

  async updateOrder(orderId: string, patch: OrderPatch) {
    const row: Partial<OrderRow> = { updated_at: toIso(Date.now()) };
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.paymentKey !== undefined) row.payment_key = patch.paymentKey;
    if (patch.method !== undefined) row.method = patch.method;
    if (patch.approvedAt !== undefined) row.approved_at = patch.approvedAt === null ? null : toIso(patch.approvedAt);
    await this.request(`${ORDER_TABLE}?order_id=eq.${encodeURIComponent(orderId)}`, {
      method: "PATCH",
      body: JSON.stringify(row),
      prefer: "return=minimal",
    });
  }

  async deleteStalePendingOrders(createdBefore: number) {
    await this.request(
      `${ORDER_TABLE}?status=eq.pending&created_at=lt.${encodeURIComponent(toIso(createdBefore))}`,
      { method: "DELETE", prefer: "return=minimal" },
    );
  }

  async deleteUnpaidAnalysesBefore(createdBefore: number) {
    await this.request(
      `${TABLE}?paid_at=is.null&created_at=lt.${encodeURIComponent(toIso(createdBefore))}`,
      { method: "DELETE", prefer: "return=minimal" },
    );
  }

  async listAnalyses() {
    // report 본문은 목록에 필요 없고 용량이 커서 빼 둔다. 장수는 generated 컬럼만 가져온다.
    const select = [
      "token",
      "status",
      "created_at",
      "updated_at",
      "name",
      "email",
      "phone",
      "marketing_opt_in",
      "relationship_status",
      "concern",
      "attribution",
      "profile",
      "report_version",
      "report_chapters_done",
      "paid_at",
      "email_sent_at",
      "email_error",
      "report_error",
      "report_retry_count",
      "report_alert_sent_at",
      "duo_pack",
      "duo_peer_token",
      "duo_role",
      "duo_partner",
    ].join(",");
    const pageSize = 1000;
    const records: AnalysisRecord[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const response = await this.request(
        `${TABLE}?select=${select}&order=created_at.desc&limit=${pageSize}&offset=${offset}`,
        { method: "GET" },
      );
      const rows = (await response.json()) as Array<Omit<Row, "report"> & { report?: Row["report"] }>;
      records.push(...rows.map((row) => fromRow({ ...row, report: null })));
      if (rows.length < pageSize) break;
    }
    return records;
  }

  async trackFunnelEvent(event: FunnelEvent) {
    const product = event.product ?? PRODUCT_DOHWA;
    const body = {
      session_id: event.sessionId,
      step: event.step,
      token: event.token,
      product,
      created_at: toIso(event.at),
    };
    // 같은 session+step+product는 PK로 한 번만. 테이블 미생성·중복은 무시한다.
    try {
      await this.request(FUNNEL_TABLE, {
        method: "POST",
        body: JSON.stringify(body),
        prefer: "return=minimal,resolution=ignore-duplicates",
      });
    } catch (error) {
      if (
        error instanceof SupabaseStoreError &&
        /HTTP (404|409)|duplicate|Could not find the table|PGRST/i.test(error.message)
      ) {
        return;
      }
      console.error("[funnel] track failed", error);
    }
  }

  async findFunnelSessionForToken(token: string) {
    try {
      const response = await this.request(
        `${FUNNEL_TABLE}?token=eq.${encodeURIComponent(token)}&select=session_id&order=created_at.desc&limit=1`,
        { method: "GET" },
      );
      const rows = (await response.json()) as Array<{ session_id: string }>;
      return rows[0]?.session_id ?? null;
    } catch (error) {
      console.error("[funnel] find session failed", error);
      return null;
    }
  }

  async hasFunnelStepForToken(step: FunnelStep, token: string) {
    try {
      const response = await this.request(
        `${FUNNEL_TABLE}?step=eq.${encodeURIComponent(step)}&token=eq.${encodeURIComponent(token)}&select=session_id&limit=1`,
        { method: "GET" },
      );
      const rows = (await response.json()) as unknown[];
      return Array.isArray(rows) && rows.length > 0;
    } catch (error) {
      console.error("[funnel] has step failed", error);
      return false;
    }
  }

  async funnelSummary(range?: FunnelSummaryRange, options?: FunnelSummaryOptions) {
    const product = options?.product ?? PRODUCT_DOHWA;
    const steps = options?.steps ?? funnelStepsForProduct(product);
    const labels = options?.labels ?? funnelLabelsForProduct(product);
    const counts = Object.fromEntries(steps.map((step) => [step, 0])) as Record<FunnelStep, number>;
    try {
      await Promise.all(
        steps.map(async (step) => {
          counts[step] = await this.countFunnelStep(step, range, product);
        }),
      );
    } catch (error) {
      // funnel_events 테이블이 없으면 0으로 돌려 관리자 화면은 열리게 한다.
      console.error("[funnel] summary failed", error);
    }
    return buildFunnelSummary(counts, { steps, labels, product });
  }

  private async countFunnelStep(
    step: FunnelStep,
    range?: FunnelSummaryRange,
    product: ProductId = PRODUCT_DOHWA,
  ): Promise<number> {
    const headers: Record<string, string> = {
      apikey: this.secretKey,
      Authorization: `Bearer ${this.secretKey}`,
      Prefer: "count=exact",
      Range: "0-0",
    };
    const filters = [`step=eq.${encodeURIComponent(step)}`, `product=eq.${encodeURIComponent(product)}`];
    if (range?.fromMs != null) filters.push(`created_at=gte.${encodeURIComponent(toIso(range.fromMs))}`);
    if (range?.toMsExclusive != null) {
      filters.push(`created_at=lt.${encodeURIComponent(toIso(range.toMsExclusive))}`);
    }
    let response: Response;
    try {
      response = await fetch(
        `${this.url}/rest/v1/${FUNNEL_TABLE}?${filters.join("&")}&select=session_id`,
        { method: "GET", headers, cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
      );
    } catch (error) {
      throw new SupabaseStoreError(`network ${String(error)}`);
    }
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new SupabaseStoreError(`HTTP ${response.status} ${body.slice(0, 200)}`);
    }
    const contentRange = response.headers.get("content-range");
    const total = contentRange?.split("/")[1];
    if (total && total !== "*" && /^\d+$/.test(total)) return Number(total);
    const rows = (await response.json().catch(() => [])) as unknown[];
    return Array.isArray(rows) ? rows.length : 0;
  }
}
