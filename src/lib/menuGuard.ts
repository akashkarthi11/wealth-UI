import { redirect } from "next/navigation";

import { ROLE, ROUTES } from "./constants";
import { requireUser } from "./currentUser";
import type { User } from "./types";

// Whether the user may use a screen that used to be admin only: an admin always may; any other role only when the menus saved for it include the key.
// A role with nothing saved (menus null) has none of these screens. The BSS decides again on every call.
export function hasMenu(user: User | null | undefined, key: string): boolean {
  return !!user && (user.role === ROLE.admin || (user.menus ?? []).includes(key));
}

// Server side, at the top of a page: sends a user who was not given this menu back to the overview.
export async function guardMenu(key: string): Promise<void> {
  const user = await requireUser();
  if (user && !hasMenu(user, key)) redirect(`${ROUTES.overview}?denied=1`);
}
