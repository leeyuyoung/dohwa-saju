import { notFound } from "next/navigation";

/** /FateNavi 아래 정의되지 않은 경로는 종합사주 404로 보낸다. */
export default function FateNaviCatchAll() {
  notFound();
}
