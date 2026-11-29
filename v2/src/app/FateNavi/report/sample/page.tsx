import type { Metadata } from "next";
import { NewYearReportScreen } from "@/components/newyear/NewYearReportScreen";
import { NewYearShell } from "@/components/newyear/NewYearShell";
import { sampleNewYearReportView } from "@/lib/server/newyearView";

export const metadata: Metadata = {
  title: "종합 리포트 예시",
  robots: { index: false, follow: false },
};

export default function NewYearReportSamplePage() {
  return (
    <NewYearShell theme="premium">
      <NewYearReportScreen report={sampleNewYearReportView()} />
    </NewYearShell>
  );
}
