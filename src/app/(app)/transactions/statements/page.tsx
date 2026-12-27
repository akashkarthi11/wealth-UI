import { redirect } from "next/navigation";

import StatementHistory from "@/components/StatementHistory";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Statement history · Portfolio" };

// A user whose navigation has no Statement history goes back to the overview; the BSS only ever returns the caller's own statements.
export default async function StatementHistoryPage() {
  if (!canOpen(await getNav(), MENU.statementHistory)) {
    redirect(ROUTES.overview);
  }
  return <StatementHistory />;
}
