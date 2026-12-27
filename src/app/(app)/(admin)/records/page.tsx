import { redirect } from "next/navigation";

import { ROUTES } from "@/lib/constants";

// Old route kept so bookmarks and the pre-migration menu still work.
export default function RecordsRedirect() {
  redirect(ROUTES.records);
}
