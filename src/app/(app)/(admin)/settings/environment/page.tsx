import EnvironmentPanel from "@/components/EnvironmentPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "Environment config · Portfolio" };

export default async function SettingsEnvironmentPage() {
  await guardMenu(MENU.settingsEnvironment);
  return <EnvironmentPanel />;
}
