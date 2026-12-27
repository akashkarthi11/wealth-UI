import { redirect } from "next/navigation";

import OrderBlocks from "@/components/OrderBlocks";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Order Blocks · Portfolio" };

// A user whose navigation has no Order Blocks goes back to the overview.
export default async function OrderBlocksPage() {
  if (!canOpen(await getNav(), MENU.orderBlocks)) {
    redirect(ROUTES.overview);
  }
  return <OrderBlocks />;
}
