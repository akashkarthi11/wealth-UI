import { redirect } from "next/navigation";

import DataQualityTabs from "@/components/DataQualityTabs";
import { MENU, ROLE, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/currentUser";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "To review · Portfolio" };

// A user whose navigation has no To review goes back to the overview; the BSS only ever returns the caller's own lines.
export default async function DataQualityPage() {
  if (!canOpen(await getNav(), MENU.dataQuality)) {
    redirect(ROUTES.overview);
  }
  const user = await getCurrentUser();
  return <DataQualityTabs isAdmin={user?.role === ROLE.admin} />;
}
