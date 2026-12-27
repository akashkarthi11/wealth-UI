import { redirect } from "next/navigation";

import RewardsPanel from "@/components/RewardsPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Rewards · Portfolio" };

// A user whose navigation has no Rewards goes back to the overview; the BSS only ever returns the caller's own rewards.
export default async function RewardsPage() {
  if (!canOpen(await getNav(), MENU.rewards)) {
    redirect(ROUTES.overview);
  }
  return <RewardsPanel />;
}
