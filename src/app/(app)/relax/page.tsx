import { redirect } from "next/navigation";

import MovieUpload from "@/components/MovieUpload";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Relax · Portfolio" };

// A user whose navigation has no Relax goes back to the overview.
export default async function MoviesPage() {
  if (!canOpen(await getNav(), MENU.movies)) {
    redirect(ROUTES.overview);
  }
  return <MovieUpload />;
}
