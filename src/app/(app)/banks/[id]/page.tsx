import { redirect } from "next/navigation";

import AccountDetailPanel from "@/components/AccountDetailPanel";
import { MENU, ROLE, ROUTES } from "@/lib/constants";
import { getCurrentUser } from "@/lib/currentUser";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Account · Portfolio" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  if (!canOpen(await getNav(), MENU.banks)) {
    redirect(ROUTES.overview);
  }
  const { id } = await params;
  const user = await getCurrentUser();
  return <AccountDetailPanel accountId={id} canEdit={user?.role === ROLE.admin} />;
}
