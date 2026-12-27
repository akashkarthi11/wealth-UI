import type { Metadata } from "next";

import AccountDeletedPage from "@/components/AccountDeletedPage";

// Public: shown once after a user deleted their own account. Not for search engines.
export const metadata: Metadata = { title: "Account deleted · Wealth", robots: { index: false, follow: false } };

export default function Page() {
  return <AccountDeletedPage />;
}
