import { redirect } from "next/navigation";

import VideoGuides from "@/components/VideoGuides";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Guides · Video ideas · Portfolio" };

// Part of Video ideas, so the same menu opens it; the BSS checks the role again on every call.
export default async function VideoGuidesPage() {
  if (!canOpen(await getNav(), MENU.videoIdeas)) {
    redirect(ROUTES.overview);
  }
  return <VideoGuides />;
}
