import SettingsLanding from "@/components/SettingsLanding";
import { getNav } from "@/lib/nav";

export const metadata = { title: "Settings · Portfolio" };

// Settings opens on a short list of its screens, as the menu table gives them to this role.
export default async function SettingsPage() {
  return <SettingsLanding nav={await getNav()} />;
}
