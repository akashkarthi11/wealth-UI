import { redirect } from "next/navigation";

import JobsPanel from "@/components/JobsPanel";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Job search · Portfolio" };

// A user whose navigation has no Job search goes back to the overview; the BSS only ever returns the caller's own answers.
export default async function JobsPage() {
  if (!canOpen(await getNav(), MENU.jobs)) {
    redirect(ROUTES.overview);
  }
  return <JobsPanel />;
}
