import "server-only";

import { randomUUID } from "node:crypto";

import { PRODUCT_DOHWA, type ProductId } from "@/lib/constants/newyear";
import type { FunnelStep } from "@/lib/funnelSteps";
import {
  buildFunnelSummary,
  funnelLabelsForProduct,
  funnelStepsForProduct,
  type FunnelEvent,
  type FunnelSummaryOptions,
  type FunnelSummaryRange,
} from "@/lib/server/funnel";
import type { AnalysisRecord, AnalysisStore, OrderPatch, OrderRecord } from "./types";

/** 개발용 보관 기간. 서버를 재시작해도 사라진다. */
const RECORD_TTL_MS = 24 * 60 * 60 * 1000;

function funnelBucketKey(product: ProductId, step: FunnelStep) {
  return `${product}\0${step}`;
}

/**
 * 개발용 메모리 저장소. Supabase 설정이 없을 때만 쓰며, 서버 프로세스 하나에서만 유효해 배포 환경에서는 쓸 수 없다.
 */
export class MemoryAnalysisStore implements AnalysisStore {
  readonly storeVersion = 4;
  private records = new Map<string, AnalysisRecord>();
  private orders = new Map<string, OrderRecord>();
  private funnel = new Map<string, Set<string>>();
  private funnelMeta = new Map<string, FunnelEvent>();

  private sweep() {
    const now = Date.now();
    for (const [token, record] of this.records) {
      if (now - record.createdAt > RECORD_TTL_MS) this.records.delete(token);
    }
  }

  async create(record: AnalysisRecord) {
    this.sweep();
    this.records.set(record.token, structuredClone(record));
  }

  async get(token: string) {
    this.sweep();
    const record = this.records.get(token);
    return record ? structuredClone(record) : null;
  }

  async update(token: string, patch: Partial<Omit<AnalysisRecord, "token" | "createdAt">>) {
    const record = this.records.get(token);
    if (!record) return;
    this.records.set(token, { ...record, ...structuredClone(patch), updatedAt: Date.now() });
  }

  async claimReportGeneration(token: string, leaseMs: number) {
    const record = this.records.get(token);
    if (!record || record.paidAt === null) return null;
    const { canClaimReportGeneration } = await import("@/lib/server/analysisClaim");
    const now = Date.now();
    if (!canClaimReportGeneration(record, now)) return null;
    const leaseToken = randomUUID();
    this.records.set(token, {
      ...record,
      status: "generating",
      reportError: null,
      reportLeaseUntil: now + leaseMs,
      reportLeaseToken: leaseToken,
      updatedAt: now,
    });
    return leaseToken;
  }

  async saveReportGeneration(
    token: string,
    leaseToken: string,
    patch: Partial<Omit<AnalysisRecord, "token" | "createdAt">>,
  ) {
    const record = this.records.get(token);
    if (!record || record.reportLeaseToken !== leaseToken) return false;
    this.records.set(token, {
      ...record,
      ...structuredClone(patch),
      reportLeaseUntil: Date.now() - 1_000,
      reportLeaseToken: null,
      updatedAt: Date.now(),
    });
    return true;
  }

  async listStalledReportTokens(staleMs: number, limit: number) {
    const now = Date.now();
    return [...this.records.values()]
      .filter(
        (r) =>
          r.status === "generating" &&
          r.paidAt !== null &&
          r.updatedAt < now - staleMs &&
          (r.reportLeaseUntil === null || r.reportLeaseUntil <= now),
      )
      .slice(0, limit)
      .map((r) => r.token);
  }


  async createOrder(order: OrderRecord) {
    if (this.orders.has(order.orderId)) throw new Error("duplicate orderId");
    this.orders.set(order.orderId, { ...order });
  }

  async getOrder(orderId: string) {
    const order = this.orders.get(orderId);
    return order ? { ...order } : null;
  }

  async findLatestPaidOrderByToken(token: string) {
    let latest: OrderRecord | null = null;
    for (const order of this.orders.values()) {
      if (order.token !== token || order.status !== "paid") continue;
      const score = order.approvedAt ?? order.createdAt;
      const latestScore = latest ? (latest.approvedAt ?? latest.createdAt) : -1;
      if (!latest || score > latestScore) latest = order;
    }
    return latest ? { ...latest } : null;
  }

  async updateOrder(orderId: string, patch: OrderPatch) {
    const order = this.orders.get(orderId);
    if (!order) return;
    this.orders.set(orderId, { ...order, ...patch, updatedAt: Date.now() });
  }

  async deleteStalePendingOrders(createdBefore: number) {
    for (const [orderId, order] of this.orders) {
      if (order.status === "pending" && order.createdAt < createdBefore) this.orders.delete(orderId);
    }
  }

  async deleteUnpaidAnalysesBefore(createdBefore: number) {
    for (const [token, record] of this.records) {
      if (record.paidAt === null && record.createdAt < createdBefore) this.records.delete(token);
    }
  }

  async listAnalyses() {
    this.sweep();
    return [...this.records.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((record) => {
        const copy = structuredClone(record);
        const chapters =
          copy.report && typeof copy.report === "object" && Array.isArray((copy.report as { chapters?: unknown }).chapters)
            ? (copy.report as { chapters: unknown[] }).chapters.length
            : 0;
        copy.reportChaptersDone = chapters;
        return copy;
      });
  }

  async trackFunnelEvent(event: FunnelEvent) {
    const product = event.product ?? PRODUCT_DOHWA;
    const key = `${product}\0${event.sessionId}\0${event.step}`;
    if (this.funnelMeta.has(key)) return;
    const stored = { ...event, product };
    this.funnelMeta.set(key, stored);
    const bucket = funnelBucketKey(product, event.step);
    const set = this.funnel.get(bucket) ?? new Set<string>();
    set.add(event.sessionId);
    this.funnel.set(bucket, set);
  }

  async findFunnelSessionForToken(token: string) {
    let latest: FunnelEvent | null = null;
    for (const event of this.funnelMeta.values()) {
      if (event.token !== token) continue;
      if (!latest || event.at > latest.at) latest = event;
    }
    return latest?.sessionId ?? null;
  }

  async hasFunnelStepForToken(step: FunnelStep, token: string) {
    for (const event of this.funnelMeta.values()) {
      if (event.step === step && event.token === token) return true;
    }
    return false;
  }

  async funnelSummary(range?: FunnelSummaryRange, options?: FunnelSummaryOptions) {
    const product = options?.product ?? PRODUCT_DOHWA;
    const steps = options?.steps ?? funnelStepsForProduct(product);
    const labels = options?.labels ?? funnelLabelsForProduct(product);
    const counts = Object.fromEntries(steps.map((step) => [step, 0])) as Record<FunnelStep, number>;

    if (!range?.fromMs && !range?.toMsExclusive) {
      for (const step of steps) {
        counts[step] = this.funnel.get(funnelBucketKey(product, step))?.size ?? 0;
      }
      return buildFunnelSummary(counts, { steps, labels, product });
    }

    for (const event of this.funnelMeta.values()) {
      if ((event.product ?? PRODUCT_DOHWA) !== product) continue;
      if (range.fromMs != null && event.at < range.fromMs) continue;
      if (range.toMsExclusive != null && event.at >= range.toMsExclusive) continue;
      if (!steps.includes(event.step)) continue;
      counts[event.step] = (counts[event.step] ?? 0) + 1;
    }
    return buildFunnelSummary(counts, { steps, labels, product });
  }
}
