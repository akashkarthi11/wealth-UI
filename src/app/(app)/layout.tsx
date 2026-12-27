import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import AppShell from "@/components/AppShell";
import OfflineBanner from "@/components/OfflineBanner";
import ServerRestarting from "@/components/ServerRestarting";
import { getSession } from "@/lib/currentUser";
import { getNav } from "@/lib/nav";
import { ROUTES } from "@/lib/constants";

export const dynamic = "force-dynamic";

// Every signed-in screen: needs a valid session, and gets the shell with the user's navigation.
// A backend that does not answer (a restart) is not a missing session: the user waits on a message and keeps the page.
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, unreachable } = await getSession();
  if (unreachable) {
    return <ServerRestarting />;
  }
  if (!user) {
    redirect(ROUTES.login);
  }
  return (
    <>
      <OfflineBanner />
      <AppShell user={user} nav={await getNav()}>{children}</AppShell>
    </>
  );
}
