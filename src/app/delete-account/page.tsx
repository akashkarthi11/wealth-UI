import type { Metadata } from "next";

import DeleteAccountPage from "@/components/DeleteAccountPage";

// Public: how to delete a Wealth account and what is deleted. The Play Store listing links here.
export const metadata: Metadata = { title: "Delete your account · Wealth" };

export default function Page() {
  return <DeleteAccountPage />;
}
