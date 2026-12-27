import { Suspense } from "react";

import GmailCallback from "@/components/GmailCallback";

export const metadata = { title: "Connecting Google · Portfolio" };

// Google's return address for Gmail and for a channel's YouTube. Signed in by the (app) layout; the BSS checks the state against the caller before it saves anything.
export default function GmailCallbackPage() {
  return (
    <Suspense>
      <GmailCallback />
    </Suspense>
  );
}
