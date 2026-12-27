import { redirect } from "next/navigation";

import InterestPanel from "@/components/InterestPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Interest · Portfolio" };

// A user whose navigation has no Interest goes back to the overview; the BSS only ever returns the caller's own accounts.
export default async function InterestPage() {
  if (!canOpen(await getNav(), MENU.interest)) {
    redirect(ROUTES.overview);
  }
  return <InterestPanel />;
}
