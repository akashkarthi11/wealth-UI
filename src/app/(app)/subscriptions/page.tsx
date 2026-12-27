import { redirect } from "next/navigation";

import SubscriptionsPanel from "@/components/SubscriptionsPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Subscriptions · Portfolio" };

// A user whose navigation has no Subscriptions goes back to the overview; the BSS only ever returns the caller's own subscriptions.
export default async function SubscriptionsPage() {
  if (!canOpen(await getNav(), MENU.subscriptions)) {
    redirect(ROUTES.overview);
  }
  return <SubscriptionsPanel />;
}
