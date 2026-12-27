import { redirect } from "next/navigation";

import ConnectionsTabs from "@/components/ConnectionsTabs";
import { MENU, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/currentUser";
import { hasMenu } from "@/lib/menuGuard";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Connections · Portfolio" };

// The one Connections page: Mine for everyone, and Common (the app-wide setup) as a second tab for an admin or a role given the Connections setting. ?tab=common opens it.
export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (!canOpen(await getNav(), MENU.myConnections)) {
    redirect(ROUTES.overview);
  }
  const user = await getCurrentUser();
  const { tab } = await searchParams;
  return <ConnectionsTabs isAdmin={hasMenu(user, MENU.settingsConnections)} initial={tab === "common" ? "common" : "mine"} />;
}
