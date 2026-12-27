import { redirect } from "next/navigation";

import VideoChannels from "@/components/VideoChannels";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Channels · Video ideas · Portfolio" };

// Part of Video ideas, so the same menu opens it; the BSS checks the role again on every call.
export default async function VideoChannelsPage() {
  if (!canOpen(await getNav(), MENU.videoIdeas)) {
    redirect(ROUTES.overview);
  }
  return <VideoChannels />;
}
