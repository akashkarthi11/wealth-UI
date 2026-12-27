import type { Metadata } from "next";

import SmsLinkPage from "@/components/SmsLinkPage";

// The page a phone opens from the SMS link. No sign-in; never indexed or passed on in a referrer. The secret is in the address after # and is read only in the browser.
export const metadata: Metadata = { title: "Connect Wealth SMS", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page() {
  return <SmsLinkPage />;
}
