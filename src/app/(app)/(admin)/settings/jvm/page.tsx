import JvmPanel from "@/components/JvmPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "JVM memory · Portfolio" };

export default async function SettingsJvmPage() {
  await guardMenu(MENU.settingsJvm);
  return <JvmPanel />;
}
