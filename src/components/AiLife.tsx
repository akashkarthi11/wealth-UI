"use client";

import { useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMonthShort, formatMoney, formatStamp } from "@/lib/format";
import type { LifeFinding, LifeGroup, LifeMonth, LifePlan, LifeView } from "@/lib/types";
import { prefetch, useApi, whenVisible } from "@/lib/useApi";

import styles from "./AiLife.module.css";
import AiPlanner from "./AiPlanner";
import BarRows, { type BarRow } from "./BarRows";
import Button from "./Button";
import Chip, { type ChipTone } from "./Chip";
import { compact } from "./DashboardShared";
import Facts from "./Facts";
import Grid from "./Grid";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

const POLL_MS = 4000;
const LEVEL_TEXT = { act: "Act on this", watch: "Keep an eye", good: "Going well" } as const;
const LEVEL_TONE: Record<LifeFinding["level"], ChipTone> = { act: "neg", watch: "warn", good: "pos" };

const percent = (value: number | null) => (value === null ? "–" : `${value.toFixed(1).replace(/\.0$/, "")}%`);

// One spending group: the last 30 days as a bar, the usual 30 days as a tick on the same scale.
function groupRow(group: LifeGroup, scale: number): BarRow {
  const onScale = (amount: number) => (scale > 0 ? Math.max(0, Math.min(100, (amount / scale) * 100)) : 0);
  const usual = group.usual === null ? "Not enough history for a usual yet" : `Usual ${formatMoney(group.usual)}`;
  const back = group.back > 0 ? ` · ${formatMoney(group.back)} came back from people` : "";
  const top = group.top.length > 0 ? ` · ${group.top.join(", ")}` : "";
  return {
    key: group.key,
    title: <>{group.label}{group.high ? <Chip tone="neg">Above usual</Chip> : null}</>,
    value: formatMoney(group.last30),
    valueNote: percent(group.share),
    bar: onScale(group.last30),
    barLabel: `${group.label}: ${formatMoney(group.last30)} in the last 30 days`,
    tone: group.high ? "neg" : undefined,
    tick: group.usual === null ? null : onScale(group.usual),
    sub: usual + back + top,
  };
}

function Months({ months }: { months: LifeMonth[] }) {
  const top = Math.max(1, ...months.map((m) => Math.max(m.income, m.spending)));
  return (
    <ul className={styles.months} aria-label="Money in and money out by month">
      {months.map((m) => (
        <li key={m.month} className={styles.month}>
          <span className={styles.pair} aria-hidden="true" title={`In ${formatMoney(m.income)}, out ${formatMoney(m.spending)}`}>
            <span className={styles.in} style={{ height: `${(m.income / top) * 100}%` }} />
            <span className={styles.out} style={{ height: `${(m.spending / top) * 100}%` }} />
          </span>
          <small>{formatMonthShort(m.month)}{m.partial ? "*" : ""}</small>
          <small className={styles.sub}>In {compact(m.income)}</small>
          <small className={styles.sub}>Out {compact(m.spending)}</small>
        </li>
      ))}
    </ul>
  );
}

function PlanBody({ plan }: { plan: LifePlan }) {
  if (plan.status === "making") return <StateMessage kind="loading" text="The AI is writing your plan. This takes up to a minute." />;
  if (plan.status === "none") return <StateMessage kind="empty" text={plan.note || "No plan yet. Make one from the figures above."} />;
  if (plan.status === "failed" || !plan.summary) return <StateMessage kind="error" text={plan.note || "The plan could not be made. Try again."} />;
  return (
    <div className={styles.plan}>
      <p className={styles.summary}>{plan.summary}</p>
      <ol className={styles.steps}>
        {plan.steps.map((step) => (
          <li key={step.findingId} className={styles.step}>
            <b>{step.title}</b>
            <span>{step.action}</span>
            {step.why ? <small className={styles.sub}>{step.why}</small> : null}
          </li>
        ))}
      </ol>
      {plan.insights?.length ? (
        <div className={styles.plan}>
          <b>What the AI noticed in your payments</b>
          <ul className={styles.steps}>
            {plan.insights.map((item) => (
              <li key={item.title} className={styles.step}>
                <b>{item.title}</b>
                <span>{item.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <small className={styles.sub}>Made {formatStamp(plan.madeAt)}{plan.model ? ` by ${plan.model}` : ""}.</small>
    </div>
  );
}

// AI Life: every figure and finding is worked out by rule on the server from the user's own transactions, accounts, holdings and debts. The AI only words the plan. Guidance from your own figures, not advice from a licensed adviser.
export default function AiLife() {
  const { data, loading, error, reload } = useApi<LifeView>(ENDPOINTS.life.view);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const making = data?.plan?.status === "making";
  // The planner below starts only once this view has loaded; its read starts now, together with this one.
  useEffect(() => prefetch([[ENDPOINTS.life.plannerView]]), []);

  useEffect(() => {
    if (!making) return undefined;
    const timer = setInterval(whenVisible(reload), POLL_MS);
    return () => clearInterval(timer);
  }, [making, reload]);

  async function makePlan() {
    setStarting(true);
    setStartError("");
    const result = await apiPost<LifeView>(ENDPOINTS.life.plan);
    setStarting(false);
    if (!result.ok) setStartError(result.error);
    reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Reading your money…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "AI Life could not be loaded."} onRetry={reload} />;
  if (data.rowsRead === 0) {
    return (
      <Stack>
        <AiPlanner />
        <StateMessage kind="empty" text="No transactions yet. AI Life starts when your bank messages, statements or entries are in." />
      </Stack>
    );
  }

  const plan: LifePlan = data.plan ?? { status: "none", requestedAt: null, madeAt: null, model: null, summary: null, note: null, steps: [], insights: [] };
  const scale = Math.max(1, ...data.groups.map((g) => Math.max(g.last30, g.usual ?? 0)));
  const sooner = data.findings.filter((f) => f.level !== "good");
  const good = data.findings.filter((f) => f.level === "good");
  const left = [
    data.copies > 0 ? `${data.copies} repeated ${data.copies === 1 ? "payment" : "payments"} counted once (${formatMoney(data.copiesAmount)})` : "",
    data.ownTransfers > 0 ? `${data.ownTransfers} ${data.ownTransfers === 1 ? "transfer" : "transfers"} between your own accounts (${formatMoney(data.ownTransfersAmount)})` : "",
    data.invested30 > 0 ? `${formatMoney(data.invested30)} put into investments` : "",
    data.debtPaid30 > 0 ? `${formatMoney(data.debtPaid30)} paid to cards and loans` : "",
    data.refunds30 > 0 ? `${formatMoney(data.refunds30)} of refunds taken off the spending` : "",
    data.fromPeople30 > 0 ? `${formatMoney(data.fromPeople30)} that people paid back, shown beside Sent to people` : "",
  ].filter(Boolean);

  return (
    <Stack>
      <PageHead
        title="AI Life"
        sub={`Your last 30 days (${formatDay(data.fromDay)} to ${formatDay(data.toDay)}) against your usual, worked out from ${data.rowsRead} transactions, your accounts, holdings and debts. The numbers come from fixed rules, not from AI. This is guidance from your own figures, not advice from a licensed adviser.`}
      >
        <Button onClick={reload}>Refresh</Button>
      </PageHead>

      <StatRow
        items={[
          { label: "Came in", value: formatMoney(data.income30), sub: data.usualIncome === null ? undefined : `Usual ${formatMoney(data.usualIncome)}` },
          { label: "Spent", value: formatMoney(data.spending30), sub: data.usualSpending === null ? "Not enough history for a usual yet" : `Usual ${formatMoney(data.usualSpending)}` },
          { label: `You keep (last ${data.rateDays} days)`, value: percent(data.savingsRate), sub: "Guide: at least 20%" },
          { label: "Bank balance lasts", value: data.cashMonths === null ? "–" : `${data.cashMonths} months`, sub: "Guide: 3 to 6 months" },
          { label: "Net worth", value: data.netWorth === null ? "–" : formatMoney(data.netWorth), sub: data.liabilities ? `Debts ${formatMoney(data.liabilities)}` : undefined },
        ]}
      />
      <AiPlanner />

      {data.keepGoal !== null ? (
        <Panel title="How much to save and invest" hint="Common guides worked out from your own figures: keep 20% of what comes in, fill the bank to 3 months of spending, then invest.">
          <Facts
            items={[
              { label: "Keep each month", value: formatMoney(data.keepGoal), sub: `You kept about ${formatMoney(Math.max(0, data.incomePerMonth - data.spendingPerMonth))} lately` },
              { label: "Bank gap to 3 months", value: formatMoney(data.emergencyGap ?? 0), sub: data.emergencyMonths ? `About ${data.emergencyMonths} months at that pace` : "Covered" },
              { label: "Then invest each month", value: formatMoney(data.keepGoal), sub: data.emergencyMonths ? "After the bank gap is filled" : "From now" },
              { label: "Invested, last 30 days", value: formatMoney(data.invested30) },
            ]}
          />
        </Panel>
      ) : null}

      <Grid split="even">
        <Panel title="What stands out" hint="Most pressing first. Each line is a fact from your figures.">
          {sooner.length === 0 && good.length === 0 ? (
            <StateMessage kind="empty" text="Nothing stands out yet." />
          ) : (
            <RowList
              wrap
              label="What stands out"
              rows={[...sooner, ...good].map((item) => ({ key: item.id, title: item.title, sub: item.detail, action: <Chip tone={LEVEL_TONE[item.level]}>{LEVEL_TEXT[item.level]}</Chip> }))}
            />
          )}
        </Panel>

        <Panel
          title="Your plan"
          hint="The AI reads your findings and your spending by payee for the last 90 days, then words a plan and points out patterns. It never sees account numbers, your own name or the names of people (they are one line). Each step is one finding."
          aside={
            <Button small onClick={makePlan} disabled={starting || making || !data.agentReady}>
              {making ? "Making…" : plan.status === "ready" ? "Make a new plan" : "Make my plan"}
            </Button>
          }
        >
          {startError ? <StateMessage kind="error" text={startError} /> : null}
          {!data.agentReady ? <StateMessage kind="empty" text={plan.note || "The AI agent is not set up, so no plan can be written. The figures above need no AI."} /> : <PlanBody plan={plan} />}
        </Panel>
      </Grid>

      <Grid split={left.length > 0 ? "left" : "even"}>
        <Panel title="Where it went" hint="The last 30 days by group. The tick is your usual for 30 days.">
          <BarRows rows={data.groups.map((g) => groupRow(g, scale))} label="Spending by group" />
          {data.ungroupedShare > 0 ? <p className={styles.note}>{percent(data.ungroupedShare)} ({formatMoney(data.ungroupedAmount)}) could not be matched to a group. A category on those payments in Transactions makes this sharper.</p> : null}
        </Panel>

        {left.length > 0 ? (
          <Panel title="Left out of the spending" hint="So the totals are not inflated.">
            <ul className={styles.left}>
              {left.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </Grid>

      <Panel
        title="Month by month"
        hint="Money in and money out. * is the month still running."
        aside={<span className={styles.legend}><span data-series="in">In</span><span data-series="out">Out</span></span>}
      >
        <Months months={data.months} />
      </Panel>
    </Stack>
  );
}
