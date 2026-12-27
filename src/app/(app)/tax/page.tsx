import { redirect } from "next/navigation";

import TaxPanel from "@/components/TaxPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Tax · Portfolio" };

// A user whose navigation has no Tax goes back to the overview; the BSS only ever returns the caller's own figures.
export default async function TaxPage() {
  if (!canOpen(await getNav(), MENU.tax)) {
    redirect(ROUTES.overview);
  }
  return <TaxPanel />;
}
