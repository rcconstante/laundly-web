import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackingPortal } from "../../features/workspace/PublicPortal";

export const metadata: Metadata = { title: "Track laundry", robots: { index: false, follow: false } };

async function TrackingResult({ searchParams }: Pick<PageProps<"/track">, "searchParams">) {
  const { code } = await searchParams;
  return <TrackingPortal initialCode={typeof code === "string" ? code.slice(0, 150) : ""} />;
}

export default function TrackPage({ searchParams }: PageProps<"/track">) {
  return <Suspense fallback={<p className="public-preview">Opening order tracking…</p>}>
    <TrackingResult searchParams={searchParams} />
  </Suspense>;
}
