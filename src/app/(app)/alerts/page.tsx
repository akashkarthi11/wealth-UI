import { redirect } from "next/navigation";

import AlertsPanel from "@/components/AlertsPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Alerts · Portfolio" };

// A user whose navigation has no Alerts goes back to the overview; the BSS only ever returns the caller's own alerts.
export default async function AlertsPage() {
  if (!canOpen(await getNav(), MENU.alerts)) {
    redirect(ROUTES.overview);
  }
  return <AlertsPanel />;
}
