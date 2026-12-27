import { redirect } from "next/navigation";

import PartyWatch from "@/components/PartyWatch";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Relax Party · Portfolio" };

// A user whose navigation has no Relax Party goes back to the overview.
export default async function PartyWatchPage() {
  if (!canOpen(await getNav(), MENU.partyWatch)) {
    redirect(ROUTES.overview);
  }
  return <PartyWatch />;
}
