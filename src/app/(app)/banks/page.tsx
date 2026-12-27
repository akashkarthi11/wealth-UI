import { redirect } from "next/navigation";

import BanksPanel from "@/components/BanksPanel";
import { MENU, ROLE, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/currentUser";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Banks · Portfolio" };

// A user whose navigation has no Banks goes back to the overview; the BSS only ever returns the caller's own accounts.
export default async function BanksPage() {
  if (!canOpen(await getNav(), MENU.banks)) {
    redirect(ROUTES.overview);
  }
  // Adding a bank or an account is for an admin; the BSS refuses anyone else.
  const user = await getCurrentUser();
  return <BanksPanel canAdd={user?.role === ROLE.admin} />;
}
