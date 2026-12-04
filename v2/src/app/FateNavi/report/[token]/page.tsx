import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FateNaviPurchasePixel } from "@/components/analytics/FateNaviPurchasePixel";
import { NewYearAfterPayLoading } from "@/components/newyear/NewYearAfterPayLoading";
import { NewYearReportScreen } from "@/components/newyear/NewYearReportScreen";
import { NewYearShell } from "@/components/newyear/NewYearShell";
import { ReportPdfButton } from "@/components/newyear/ReportPdfButton";
import {
  NEWYEAR_CHECKOUT_OPEN,
  NEWYEAR_REPORT_PRICE,
  NEWYEAR_REPORT_PRICE_DUO,
  PRODUCT_NEWYEAR,
  productOf,
} from "@/lib/constants/newyear";
import { TOKEN_PATTERN } from "@/lib/server/analysis";
import { previewNewYearReportView, toNewYearReportView } from "@/lib/server/newyearView";
import { getAnalysisStore } from "@/lib/server/store";

export const metadata: Metadata = {
  title: "종합 리포트",
  robots: { index: false, follow: false },
};

export default async function NewYearReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getAnalysisStore();
  const record = TOKEN_PATTERN.test(token) ? await store.get(token) : null;
  if (!record) notFound();
  if (productOf(record) !== PRODUCT_NEWYEAR) redirect(record.paidAt ? `/report/${token}` : `/result/${token}`);
  if (record.paidAt === null) {
    if (!NEWYEAR_CHECKOUT_OPEN) {
      const preview = previewNewYearReportView(record);
      return (
        <NewYearShell
          theme="premium"
          headerAction={<ReportPdfButton fileName={`${preview.name}님_종합리포트`} />}
        >
          <NewYearReportScreen report={preview} />
        </NewYearShell>
      );
    }
    redirect(`/FateNavi2/result/${token}`);
  }

  const paidOrder = await store.findLatestPaidOrderByToken(token);
  const duoPack = Boolean(record.duoPack && record.duoPeerToken);
  const purchaseValue = paidOrder?.amount ?? (duoPack ? NEWYEAR_REPORT_PRICE_DUO : NEWYEAR_REPORT_PRICE);
  const purchasePixel =
    paidOrder != null ? (
      <FateNaviPurchasePixel
        token={token}
        value={purchaseValue}
        orderId={paidOrder.orderId}
        numItems={purchaseValue === NEWYEAR_REPORT_PRICE_DUO || duoPack ? 2 : 1}
      />
    ) : null;

  const report = toNewYearReportView(record);
  if (!report) {
    return (
      <NewYearShell
        theme="premium"
        tone="ink"
        showFooter={false}
        headerBanner="/images/fatenavi4/checkout-hero.jpg"
      >
        {purchasePixel}
        <NewYearAfterPayLoading token={token} revealOnReady />
      </NewYearShell>
    );
  }

  return (
    <NewYearShell
      theme="premium"
      headerAction={<ReportPdfButton fileName={`${report.name}님_종합리포트`} />}
    >
      {purchasePixel}
      <NewYearReportScreen report={report} />
    </NewYearShell>
  );
}
