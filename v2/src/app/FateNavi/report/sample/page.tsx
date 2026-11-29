import type { Metadata } from "next";
import { NewYearReportScreen } from "@/components/newyear/NewYearReportScreen";
import { NewYearShell } from "@/components/newyear/NewYearShell";
import { ReportPdfButton } from "@/components/newyear/ReportPdfButton";
import { sampleNewYearReportView } from "@/lib/server/newyearView";

export const metadata: Metadata = {
  title: "종합 리포트 예시",
  robots: { index: false, follow: false },
};

export default function NewYearReportSamplePage() {
  const report = sampleNewYearReportView();
  return (
    <NewYearShell
      theme="premium"
      headerAction={<ReportPdfButton fileName={`${report.name}님_종합리포트`} />}
    >
      <NewYearReportScreen report={report} />
    </NewYearShell>
  );
}
