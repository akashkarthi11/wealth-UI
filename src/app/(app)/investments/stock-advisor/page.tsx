import { redirect } from "next/navigation";

import StockAdvisor from "@/components/StockAdvisor";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Stock Advisor · Portfolio" };

// A user whose navigation has no Investments goes back to the overview; every user sees the same list, and the BSS lets only an admin start a run by hand.
export default async function StockAdvisorPage() {
  if (!canOpen(await getNav(), MENU.investments)) {
    redirect(ROUTES.overview);
  }
  return <StockAdvisor />;
}
