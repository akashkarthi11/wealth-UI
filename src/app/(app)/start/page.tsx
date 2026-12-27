import { redirect } from "next/navigation";

import { ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/currentUser";
import { getNav } from "@/lib/nav";
import type { NavMenu } from "@/lib/types";

const flat = (nav: NavMenu[]): NavMenu[] => nav.flatMap((item) => [item, ...flat(item.children)]);

// Where a signed-in user lands: the home screen they chose in My profile when their menu still has it, else the overview.
export default async function StartPage() {
  const user = await getCurrentUser();
  const nav = await getNav();
  const home = user?.homeScreen ? flat(nav).find((item) => item.key === user.homeScreen) : undefined;
  redirect(home ? home.route : ROUTES.overview);
}
