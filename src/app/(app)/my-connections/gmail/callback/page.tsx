import { Suspense } from "react";

import GmailCallback from "@/components/GmailCallback";

export const metadata = { title: "Connecting Gmail · Portfolio" };

// Signed in by the (app) layout; the BSS checks the state against the caller before it saves anything.
export default function GmailCallbackPage() {
  return (
    <Suspense>
      <GmailCallback />
    </Suspense>
  );
}
