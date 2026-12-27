"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import AngelOneDataSection from "./AngelOneDataSection";
import DataQualityPanel from "./DataQualityPanel";
import styles from "./DataQualityTabs.module.css";
import EvidencePanel from "./EvidencePanel";
import GmailDataSection from "./GmailDataSection";
import PageHead from "./PageHead";
import Stack from "./Stack";

const TABS = [
  { key: "review", label: "Review", admin: false },
  { key: "gmail", label: "From Gmail", admin: false },
  { key: "angel-one", label: "From Angel One", admin: false },
  { key: "stock-evidence", label: "Stock evidence", admin: true },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function Tabs({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const asked = useSearchParams().get("tab");
  const tabs = TABS.filter((item) => isAdmin || !item.admin);
  const tab: TabKey = tabs.some((item) => item.key === asked) ? (asked as TabKey) : "review";

  // The tab lives in the address (?tab=gmail), so a reload or a shared link keeps it; Review is the default and has no parameter.
  function open(next: TabKey) {
    router.replace(next === "review" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <Stack>
      <PageHead title="To review" sub="Entries the app is not sure about. Each one needs a single decision from you." />
      <div className={styles.tabs} role="tablist" aria-label="To review sections">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            id={`dq-tab-${item.key}`}
            aria-selected={tab === item.key}
            aria-controls="dq-panel"
            className={`${styles.tab} ${tab === item.key ? styles.tabOn : ""}`}
            onClick={() => open(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div id="dq-panel" role="tabpanel" aria-labelledby={`dq-tab-${tab}`}>
        {tab === "review" ? <DataQualityPanel /> : null}
        {tab === "gmail" ? <GmailDataSection /> : null}
        {tab === "angel-one" ? <AngelOneDataSection isAdmin={isAdmin} /> : null}
        {tab === "stock-evidence" ? <EvidencePanel /> : null}
      </div>
    </Stack>
  );
}

// To review with sections as a row of pills: Review (what needs a decision), From Gmail (reading alerts and statements), From Angel One (fetching holdings and, for an admin, the price history of every held stock) and, for an admin, Stock evidence (the stored statements, announcements and technicals per stock).
export default function DataQualityTabs({ isAdmin }: { isAdmin: boolean }) {
  return (
    <Suspense fallback={null}>
      <Tabs isAdmin={isAdmin} />
    </Suspense>
  );
}
