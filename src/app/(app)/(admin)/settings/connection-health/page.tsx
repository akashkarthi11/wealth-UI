import ConnectionHealth from "@/components/ConnectionHealth";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "Connection health · Portfolio" };

// A screen that used to be admin only: any role that was given the menu may open it.
export default async function ConnectionHealthPage() {
  await guardMenu(MENU.connectionHealth);
  return <ConnectionHealth />;
}
