import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NewYearReportScreen } from "@/components/newyear/NewYearReportScreen";
import { NewYearShell } from "@/components/newyear/NewYearShell";
import { ReportPdfButton } from "@/components/newyear/ReportPdfButton";
import { ReportWaiting } from "@/components/result/ReportWaiting";
import { NEWYEAR_CHECKOUT_OPEN, PRODUCT_NEWYEAR, productOf } from "@/lib/constants/newyear";
import { TOKEN_PATTERN } from "@/lib/server/analysis";
import { previewNewYearReportView, toNewYearReportView } from "@/lib/server/newyearView";
import { getAnalysisStore } from "@/lib/server/store";

export const metadata: Metadata = {
  title: "종합 리포트",
  robots: { index: false, follow: false },
};

const WAITING = [
  "종합 리포트 1~15장을 준비하고 있습니다.",
  "타고난 사주와 성격부터 풀어 쓰고 있습니다.",
  "대운·재물·직업·인연 장을 이어 쓰고 있습니다.",
  "2027년 종합·분야·월별 운세를 정리하고 있습니다.",
  "입력하신 고민에 맞춰 마지막 장을 쓰고 있습니다.",
] as const;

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
      <NewYearShell theme="premium" showFooter={false}>
        <ReportWaiting
          token={token}
          failed={record.status === "failed"}
          messages={WAITING}
          failedTitle="리포트를 쓰다 잠시 멈췄습니다."
          failedDetail="결제는 확인되었습니다. 다시 쓰면 이어서 장을 채웁니다."
          retryLabel="다시 쓰기"
          hint="장수가 많아 보통 10~20분 걸립니다. 화면을 닫아도 완성되면 이메일로 보내 드립니다."
          giveUpAfterMs={25 * 60 * 1000}
          bloomTimeConstantMs={8 * 60 * 1000}
        />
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
