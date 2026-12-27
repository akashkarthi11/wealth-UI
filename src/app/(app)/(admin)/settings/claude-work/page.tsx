import ClaudeWorkPanel from "@/components/ClaudeWorkPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "Claude work · Portfolio" };

export default async function SettingsClaudeWorkPage() {
  await guardMenu(MENU.settingsClaudeWork);
  return <ClaudeWorkPanel />;
}
