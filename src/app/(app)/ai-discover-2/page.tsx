import { redirect } from "next/navigation";

import AiDiscover2 from "@/components/AiDiscover2";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "AI Discover 2 · Portfolio" };

// A user whose navigation has no AI Discover 2 goes back to the overview; the list is the same for everyone, the fit lines come from the caller's own holdings.
export default async function AiDiscover2Page() {
  if (!canOpen(await getNav(), MENU.aiDiscover2)) {
    redirect(ROUTES.overview);
  }
  return <AiDiscover2 />;
}
