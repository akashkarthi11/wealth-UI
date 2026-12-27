import PasswordResetPanel from "@/components/PasswordResetPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "Reset a password · Portfolio" };

export default async function SettingsPasswordPage() {
  await guardMenu(MENU.settingsPassword);
  return <PasswordResetPanel />;
}
