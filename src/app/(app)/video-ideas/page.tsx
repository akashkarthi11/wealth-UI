import { redirect } from "next/navigation";

import VideoIdeas from "@/components/VideoIdeas";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Video ideas · Portfolio" };

// An admin-only menu: anyone whose navigation has no Video ideas goes back to the overview; the BSS checks the role again on every call.
export default async function VideoIdeasPage() {
  if (!canOpen(await getNav(), MENU.videoIdeas)) {
    redirect(ROUTES.overview);
  }
  return <VideoIdeas />;
}
