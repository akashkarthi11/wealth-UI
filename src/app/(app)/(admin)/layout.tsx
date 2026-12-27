import type { ReactNode } from "react";

// The screens that used to be admin only. Each page checks its own menu (lib/menuGuard.ts): an admin always may, any other role only when it was given that menu in Menus by role;
// the BSS decides again on every data call.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
