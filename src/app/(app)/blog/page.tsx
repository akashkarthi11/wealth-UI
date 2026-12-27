import { redirect } from "next/navigation";

import Blog from "@/components/Blog";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Blog · Portfolio" };

// An admin-only menu: anyone whose navigation has no Blog goes back to the overview; the BSS checks the role again on every call.
export default async function BlogPage() {
  if (!canOpen(await getNav(), MENU.blog)) {
    redirect(ROUTES.overview);
  }
  return <Blog />;
}
