import { redirect } from "next/navigation";

import PriceHistory from "@/components/PriceHistory";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Price history · Portfolio" };

// A user whose navigation has no Investments goes back to the overview; the BSS only ever returns the caller's own holdings.
export default async function PriceHistoryPage() {
  if (!canOpen(await getNav(), MENU.investments)) {
    redirect(ROUTES.overview);
  }
  return <PriceHistory />;
}
