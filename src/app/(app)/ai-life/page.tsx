import { redirect } from "next/navigation";

import AiLife from "@/components/AiLife";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "AI Life · Portfolio" };

// A user whose navigation has no AI Life goes back to the overview; every user sees only their own figures.
export default async function AiLifePage() {
  if (!canOpen(await getNav(), MENU.aiLife)) {
    redirect(ROUTES.overview);
  }
  return <AiLife />;
}
