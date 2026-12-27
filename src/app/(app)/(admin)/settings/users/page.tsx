import UsersPanel from "@/components/UsersPanel";
import { MENU, ROLE } from "@/lib/constants";
import { getCurrentUser } from "@/lib/currentUser";
import { guardMenu } from "@/lib/menuGuard";

export const metadata = { title: "Users · Portfolio" };

export default async function SettingsUsersPage() {
  await guardMenu(MENU.settingsUsers);
  const user = await getCurrentUser();
  // Deactivate and Remove are shown to the admin only; the server refuses them for anyone else.
  return <UsersPanel currentUserId={user?.id ?? ""} isAdmin={user?.role === ROLE.admin} />;
}
