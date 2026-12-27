import type { Metadata } from "next";

import PrivacyPage from "@/components/PrivacyPage";

// The privacy policy of Wealth and the Wealth SMS app. Public: the app, the Play Protect appeal and the phone's install screen link here.
export const metadata: Metadata = { title: "Privacy · Wealth" };

export default function Page() {
  return <PrivacyPage />;
}
