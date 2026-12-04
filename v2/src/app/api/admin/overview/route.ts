import { PRODUCT_NEWYEAR, productOf, type ProductId } from "@/lib/constants/newyear";
import { isAiSajuChaptersReport } from "@/lib/server/ai/reportSchema.sajuChapters";
import {
  buildFunnelSummary,
  funnelLabelsForProduct,
  funnelStepsForProduct,
  parseFunnelDateRange,
  type FunnelStep,
} from "@/lib/server/funnel";
import { isAdminConfigured, requireAdminSession } from "@/lib/server/adminAuth";
import { jsonError as fail } from "@/lib/server/http";
import { getAnalysisStore, type Attribution } from "@/lib/server/store";
import { relationshipLabel, type RelationshipStatus } from "@/lib/validation/analysisInput";

function attributionLabel(attribution: Attribution | null | undefined) {
  if (!attribution) return "—";
  const parts = [attribution.utmSource, attribution.utmCampaign, attribution.utmContent].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

/** 운명내비 저장 시 연애/직업 라벨을 concern에 합쳐 둔 값을 다시 분리한다. */
function parseConcernBlob(concern: string | null | undefined) {
  if (!concern?.trim()) return { job: null as string | null, concernText: null as string | null };
  const parts = concern
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  let job: string | null = null;
  const rest: string[] = [];
  for (const part of parts) {
    if (part.startsWith("연애/결혼:")) continue;
    if (part.startsWith("직업/직무:")) {
      job = part.slice("직업/직무:".length).trim() || null;
      continue;
    }
    rest.push(part);
  }
  return { job, concernText: rest.join("\n\n").trim() || null };
}

function chapterProgress(record: {
  report: unknown;
  concern: string | null;
  reportChaptersDone?: number;
}) {
  const fromReport = isAiSajuChaptersReport(record.report) ? record.report.chapters.length : null;
  const done =
    fromReport ??
    (typeof record.reportChaptersDone === "number" ? record.reportChaptersDone : 0);
  return {
    chaptersDone: done,
    chaptersTotal: record.concern?.trim() ? 15 : 14,
  };
}

export async function GET(request: Request) {
  if (!isAdminConfigured()) return fail(404, "Not found");
  if (!(await requireAdminSession())) return fail(401, "로그인이 필요합니다.");

  const params = new URL(request.url).searchParams;
  const product: ProductId = params.get("product") === PRODUCT_NEWYEAR ? PRODUCT_NEWYEAR : "dohwa";
  const funnelRange = parseFunnelDateRange(params.get("from"), params.get("to"));
  const store = getAnalysisStore();

  const funnelSteps = funnelStepsForProduct(product);
  const funnelLabels = funnelLabelsForProduct(product);
  const funnelResult = await store.funnelSummary(funnelRange, { product, steps: funnelSteps, labels: funnelLabels }).catch(
    (error) => {
      console.error("[admin/overview] funnel", error);
      const zeros = Object.fromEntries(funnelSteps.map((step) => [step, 0])) as Record<FunnelStep, number>;
      return buildFunnelSummary(zeros, { steps: funnelSteps, labels: funnelLabels, product });
    },
  );

  let records;
  try {
    records = await store.listAnalyses();
  } catch (error) {
    console.error("[admin/overview] analyses", error);
    const detail = error instanceof Error ? error.message.replace(/sb_secret_[^\s]+/g, "[secret]") : "unknown";
    return fail(500, `제출 목록을 불러오지 못했습니다. (${detail.slice(0, 160)})`);
  }

  const analyses = records.flatMap((record) => {
    const parsed = parseConcernBlob(record.concern);
    const progress = chapterProgress(record);
    const relationship =
      record.relationshipStatus != null
        ? relationshipLabel(record.relationshipStatus as RelationshipStatus)
        : "—";
    const base = {
      token: record.token,
      product: productOf(record),
      createdAt: record.createdAt,
      name: record.name,
      email: record.email,
      phone: record.phone,
      marketingOptIn: record.marketingOptIn,
      attributionLabel: attributionLabel(record.attribution),
      paidAt: record.paidAt,
      status: record.status,
      emailSentAt: record.emailSentAt,
      emailError: record.emailError,
      reportError: record.reportError,
      relationshipLabel: relationship,
      job: parsed.job,
      concernText: parsed.concernText,
      chaptersDone: progress.chaptersDone,
      chaptersTotal: progress.chaptersTotal,
    };
    try {
      const { solarDate, birthTime, lunarDate } = record.profile.calculation;
      return [
        {
          ...base,
          birth: {
            solar: `${solarDate.year}-${String(solarDate.month).padStart(2, "0")}-${String(solarDate.day).padStart(2, "0")}`,
            lunar: `${lunarDate.year}-${String(lunarDate.month).padStart(2, "0")}-${String(lunarDate.day).padStart(2, "0")}${lunarDate.isLeapMonth ? "(윤)" : ""}`,
            time: birthTime
              ? `${String(birthTime.hour).padStart(2, "0")}:${String(birthTime.minute).padStart(2, "0")}`
              : "모름",
          },
        },
      ];
    } catch (error) {
      console.error("[admin/overview] map record", record.token, error);
      return [
        {
          ...base,
          birth: { solar: "—", lunar: "—", time: "—" },
        },
      ];
    }
  });

  const visible = analyses.filter((row) => row.product === product);

  return Response.json(
    { funnel: funnelResult, analyses: visible, generatedAt: Date.now() },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
