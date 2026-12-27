"use client";

import Link from "next/link";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { LifePlannerView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./MoneyHealth.module.css";
import Panel from "./Panel";

const GOAL_NAMES: Record<string, string> = { safety: "Safety net", buy: "A purchase", home: "Home", edu: "Child's education", retire: "Retirement", debt: "Be debt-free", custom: "Your goal" };
const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

// The dashboard card for the AI Life planner: the four health checks and the monthly target from the saved answers, or a way in when there are none. Quiet when the planner cannot be read.
export default function MoneyHealth() {
  const { data } = useApi<LifePlannerView>(ENDPOINTS.life.plannerView);
  if (!data) return null;
  const r = data.result;
  if (!data.saved || !r || r.error) {
    return (
      <Panel title="Money health" hint="Tell us your age and a goal. We check four things about your money and work out what to save each month.">
        <Link href={ROUTES.aiLife} className={styles.link}>Plan a goal</Link>
      </Panel>
    );
  }
  const checks = [
    { key: "Share of income saved", value: `${r.shareSaved.toFixed(1)}%`, met: r.metShare },
    { key: "Emergency money", value: r.bankMonths === null ? "not set" : `${r.bankMonths.toFixed(1)} months`, met: r.metBank, guide: `target ${months(r.cushionMonths)}` },
    { key: "Card use", value: r.cardUse === null ? "no card" : `${r.cardUse.toFixed(0)}% of limit`, met: r.metCard },
    { key: "Loan payments", value: `${r.emiShare.toFixed(0)}% of income`, met: r.metEmi },
  ];
  const met = checks.filter((c) => c.met).length;
  const goal = GOAL_NAMES[r.goal] ?? "Your goal";
  return (
    <Panel title="Money health" hint="Four rule checks on your own figures from your saved plan. Not a credit score." aside={<Link href={ROUTES.aiLife} className={styles.link}>Open plan</Link>}>
      <p className={styles.score}><b>{met} of 4</b> checks met</p>
      <ul className={styles.checks}>
        {checks.map((c) => (
          <li key={c.key}>
            <span>{c.key}: <b>{c.value}</b>{c.guide && !c.met ? <small> ({c.guide})</small> : null}</span>
            <span className={c.met ? styles.met : styles.watch}>{c.met ? "✓ Met" : "◆ Room to improve"}</span>
          </li>
        ))}
      </ul>
      <p className={styles.goal}>
        {goal}: {r.retiringSoon ? `your investments may last about ${r.lastsToAge ? `to age ${r.lastsToAge}` : "a while"}` : r.need === null ? "cannot be reached in the time you chose" : `save ${formatMoney(r.need)} a month (today's money)`}
      </p>
    </Panel>
  );
}
