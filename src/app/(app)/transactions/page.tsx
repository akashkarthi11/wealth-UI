import { redirect } from "next/navigation";
import { Suspense } from "react";

import TransactionsPanel from "@/components/TransactionsPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Transactions · Karthi Portfolio" };

// A user whose navigation has no Transactions goes back to the overview; the BSS only ever returns the caller's own transactions.
export default async function TransactionsPage() {
  if (!canOpen(await getNav(), MENU.transactions)) {
    redirect(ROUTES.overview);
  }
  return (
    <Suspense>
      <TransactionsPanel />
    </Suspense>
  );
}
