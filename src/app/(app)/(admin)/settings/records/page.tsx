import RecordsPanel from "@/components/RecordsPanel";
import { guardMenu } from "@/lib/menuGuard";
import { MENU } from "@/lib/constants";

export const metadata = { title: "Records · Portfolio" };

export default async function RecordsPage() {
  await guardMenu(MENU.records);
  return <RecordsPanel />;
}
