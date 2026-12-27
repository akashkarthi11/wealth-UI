import ApiUsagePanel from "@/components/ApiUsagePanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "API usage · Portfolio" };

export default async function SettingsApiUsagePage() {
  await guardMenu(MENU.settingsApiUsage);
  return <ApiUsagePanel />;
}
