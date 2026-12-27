import RolesPanel from "@/components/RolesPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "Menus by role · Portfolio" };

export default async function SettingsMenusPage() {
  await guardMenu(MENU.settingsMenus);
  return <RolesPanel />;
}
