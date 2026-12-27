import SmsSendersPanel from "@/components/SmsSendersPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "SMS senders · Portfolio" };

export default async function SettingsSmsSendersPage() {
  await guardMenu(MENU.settingsSmsSenders);
  return <SmsSendersPanel />;
}
