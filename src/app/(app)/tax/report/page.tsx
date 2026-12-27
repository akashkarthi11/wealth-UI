import { redirect } from "next/navigation";

import TaxReport from "@/components/TaxReport";
import { MENU, ROUTES } from "@/lib/constants";
import { canOpen, getNav } from "@/lib/nav";

export const metadata = { title: "Tax report · Portfolio" };

export default async function TaxReportPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  if (!canOpen(await getNav(), MENU.tax)) {
    redirect(ROUTES.overview);
  }
  const year = Number((await searchParams).year);
  return <TaxReport year={Number.isInteger(year) ? year : null} />;
}
