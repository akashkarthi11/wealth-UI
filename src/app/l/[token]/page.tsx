import { headers } from "next/headers";
import type { Metadata } from "next";

import LendViewPanel from "@/components/LendViewPanel";
import { bffPost } from "@/lib/bff";
import { BFF_PATHS, MESSAGES } from "@/lib/constants";
import { messageFor } from "@/lib/errors";
import type { LendView } from "@/lib/types";

// A person's own page, opened from the link the owner shared. No sign-in. Never kept, indexed or passed on in a referrer; always read fresh.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your account", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const forwarded = (await headers()).get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || undefined;
  const result = await bffPost<LendView>(BFF_PATHS.lendView, { token }, { ip });
  const data = result.body?.status === 1 ? result.body.data : null;
  if (!data) {
    // One answer for a wrong, old or turned-off link; the page never says which.
    const message = result.body ? messageFor(result.body.errorCode) : MESSAGES.notReachable;
    return <LendViewPanel message={message} view={null} />;
  }
  return <LendViewPanel message="" view={data} token={token} />;
}
