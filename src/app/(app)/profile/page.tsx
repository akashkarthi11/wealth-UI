import ProfilePanel from "@/components/ProfilePanel";
import { requireUser } from "@/lib/currentUser";
import { getNav } from "@/lib/nav";

export const metadata = { title: "My profile · Portfolio" };

// Every signed-in user: their own details, preferences, statement details and password.
export default async function ProfilePage() {
  const user = await requireUser();
  if (!user) return null;
  const nav = await getNav();
  return <ProfilePanel user={user} homes={nav.map((item) => ({ key: item.key, label: item.label }))} />;
}
