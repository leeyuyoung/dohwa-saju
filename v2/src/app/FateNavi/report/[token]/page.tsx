import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NewYearAfterPayLoading } from "@/components/newyear/NewYearAfterPayLoading";
import { NewYearReportScreen } from "@/components/newyear/NewYearReportScreen";
import { NewYearShell } from "@/components/newyear/NewYearShell";
import { ReportPdfButton } from "@/components/newyear/ReportPdfButton";
import { NEWYEAR_CHECKOUT_OPEN, PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import { TOKEN_PATTERN } from "@/lib/server/analysis";
import { previewNewYearReportView, toNewYearReportView } from "@/lib/server/newyearView";
import { getAnalysisStore } from "@/lib/server/store";

export const metadata: Metadata = {
  title: "종합 리포트",
  robots: { index: false, follow: false },
};

export default async function NewYearReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const record = TOKEN_PATTERN.test(token) ? await getAnalysisStore().get(token) : null;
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

  const report = toNewYearReportView(record);
  if (!report) {
    return (
      <NewYearShell
        theme="premium"
        tone="ink"
        showFooter={false}
        headerBanner="/images/fatenavi4/checkout-hero.jpg"
      >
        <NewYearAfterPayLoading token={token} revealOnReady />
      </NewYearShell>
    );
  }

  return (
    <NewYearShell
      theme="premium"
      headerAction={<ReportPdfButton fileName={`${report.name}님_종합리포트`} />}
    >
      <NewYearReportScreen report={report} />
    </NewYearShell>
  );
}
