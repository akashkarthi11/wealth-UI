import { redirect } from "next/navigation";

import AiDiscover from "@/components/AiDiscover";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "AI Discover · Portfolio" };

// A user whose navigation has no AI Discover goes back to the overview; every user sees the same shares, each with a quantity worked out from their own holdings.
export default async function AiDiscoverPage() {
  if (!canOpen(await getNav(), MENU.aiDiscover)) {
    redirect(ROUTES.overview);
  }
  return <AiDiscover />;
}
