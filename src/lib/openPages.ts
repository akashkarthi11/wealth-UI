import type { Metadata } from "next";

import { BLOG_SITE } from "./constants";

// The public tools, as Google and shared links show them. The blog's own page is the main address of each.
export const OPEN_PAGES = {
  "bank-rates": {
    title: "Free Bank Interest Rates: Compare Savings Accounts",
    description: "Free: savings account interest rates read from each bank's own page, with what your balance would earn in a year. No login.",
  },
  "vda-report": {
    title: "Free VDA Tax Report Generator for Crypto (Schedule VDA)",
    description: "Free crypto tax report for India. Add your trades or upload an Excel, PDF or CSV file to get Schedule VDA rows, 30% tax, 4% cess and TDS. No login; your trades stay on your device.",
  },
} as const;
export type OpenPageKey = keyof typeof OPEN_PAGES;

export function openMetadata(key: OpenPageKey): Metadata {
  const { title, description } = OPEN_PAGES[key];
  const url = `${BLOG_SITE}/p/${key}.html`;
  return { title: `${title} | Rupee Kanakku`, description, alternates: { canonical: url }, openGraph: { title, description, url }, appleWebApp: { title: "Rupee Kanakku" } };
}

// Tells Google that the tool is a web app with a price of 0. No rating is claimed: there is none.
export function openAppData(key: OpenPageKey): string {
  const { title, description } = OPEN_PAGES[key];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: title,
    description,
    url: `${BLOG_SITE}/p/${key}.html`,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: 0, priceCurrency: "INR" },
  });
}
