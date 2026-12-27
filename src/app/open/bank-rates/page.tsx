import { headers } from "next/headers";

import OpenBankRates from "@/components/OpenBankRates";
import { bffPost } from "@/lib/bff";
import { BFF_PATHS } from "@/lib/constants";
import { openAppData, openMetadata } from "@/lib/openPages";
import type { OpenBankRate } from "@/lib/types";

// Public page of the blog: the savings rates banks publish. No sign-in, nothing about any user.
export const dynamic = "force-dynamic";
export const metadata = openMetadata("bank-rates");

// ?embed=1: shown inside a page of the blog, which has the header and the title already.
export default async function Page({ searchParams }: { searchParams: Promise<{ embed?: string }> }) {
  const embed = (await searchParams).embed === "1";
  const forwarded = (await headers()).get("x-forwarded-for");
  const result = await bffPost<OpenBankRate[]>(BFF_PATHS.openBankRates, {}, { ip: forwarded?.split(",")[0]?.trim() || undefined });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: openAppData("bank-rates") }} />
      <OpenBankRates rates={result.body?.status === 1 ? result.body.data ?? [] : []} embed={embed} />
    </>
  );
}
