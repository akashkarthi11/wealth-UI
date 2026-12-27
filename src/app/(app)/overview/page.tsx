import { redirect } from "next/navigation";

import OverviewPanel from "@/components/OverviewPanel";
import Panel from "@/components/Panel";
import { MENU } from "@/lib/constants";
import { requireUser } from "@/lib/currentUser";
import { canOpen, firstRoute, getNav } from "@/lib/nav";

export const metadata = { title: "Overview · Portfolio" };

// Where a user lands after sign in. Without the Overview menu they go to the first screen their navigation has; with none, they are told why.
export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const denied = (await searchParams).denied === "1";
  const user = await requireUser();
  if (!user) return null;
  const nav = await getNav();
  if (canOpen(nav, MENU.overview)) {
    return (
      <>
        {denied ? <Panel title="No access" hint="You do not have access to that screen. Ask the owner if you need it." /> : null}
        <OverviewPanel />
      </>
    );
  }
  const first = firstRoute(nav);
  if (first) {
    redirect(first);
  }
  return <Panel title="No menus yet" hint="No menus are turned on for your account. Ask the owner to turn some on." />;
}
