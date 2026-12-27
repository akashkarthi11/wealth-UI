import { redirect } from "next/navigation";

import PeoplePanel from "@/components/PeoplePanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "People · Portfolio" };

// A user whose navigation has no People goes back to the overview; the BSS only ever returns the caller's own people.
export default async function PeoplePage() {
  if (!canOpen(await getNav(), MENU.lending)) {
    redirect(ROUTES.overview);
  }
  return <PeoplePanel />;
}
