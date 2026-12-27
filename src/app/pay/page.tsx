import type { Metadata } from "next";

import PayPage from "@/components/PayPage";

// A payment request someone sent: public, no sign-in, and it only shows what is in its own address. The button opens the UPI app with the details filled in.
export const metadata: Metadata = { title: "Pay · Wealth", robots: { index: false, follow: false } };

type Search = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export default async function Page({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  return <PayPage upiId={first(params.pa)} name={first(params.pn).slice(0, 60)} amount={first(params.am)} note={first(params.tn).slice(0, 60)} />;
}
