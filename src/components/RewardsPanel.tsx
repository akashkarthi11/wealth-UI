"use client";

import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, formatMonthShort, formatWhole } from "@/lib/format";
import type { RewardItem, RewardLine, RewardsView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Chip from "./Chip";
import ColumnChart from "./ColumnChart";
import Grid from "./Grid";
import Mono from "./Mono";
import OffersPanel from "./OffersPanel";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import RowList, { type RowItem } from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

const payments = (count: number): string => (count === 1 ? "1 payment" : `${count} payments`);
const points = (count: number): string => `${count.toLocaleString("en-IN")} points`;

// One card or one month: what was credited, and under it what is still expected.
function lineRow(line: RewardLine, month: boolean): RowItem {
  return {
    key: line.label,
    lead: month ? undefined : <Mono name={line.label} />,
    title: month ? formatMonthShort(line.label) : line.label,
    sub: payments(line.count),
    value: formatWhole(line.credited),
    tone: line.credited > 0 ? "pos" : undefined,
    note: line.expected > 0 ? `Expected ${formatWhole(line.expected)}` : undefined,
  };
}

function activityRow(item: RewardItem, credited: boolean): RowItem {
  return {
    key: `${credited ? "credited" : "expected"}-${item.id}`,
    title: item.title,
    sub: `${formatDay(item.day)} · ${item.account}${item.amount !== null ? ` · on ${formatMoney(item.amount)}` : ""}`,
    value: item.kind === "points" ? points(item.benefit) : formatMoney(item.benefit),
    tone: credited ? "pos" : undefined,
    note: credited ? <Chip tone="pos">Credited</Chip> : <Chip>Expected</Chip>,
  };
}

// The Rewards screen: cashback already credited, cashback the card offers say is on its way, and both by card and month.
export default function RewardsPanel() {
  const rewards = useApi<RewardsView>(ENDPOINTS.rewards.view, {});
  if (rewards.loading && !rewards.data) return <StateMessage kind="loading" text="Loading your rewards…" />;
  if (rewards.error || !rewards.data) return <StateMessage kind="error" text={rewards.error || "The rewards could not be loaded."} onRetry={rewards.reload} />;
  const view = rewards.data;
  const months = [...view.months].sort((a, b) => a.label.localeCompare(b.label));
  // Expected rewards from offers and the latest credits, together, newest first.
  const activity = [
    ...view.expectedItems.map((item) => ({ item, credited: false })),
    ...view.creditedItems.map((item) => ({ item, credited: true })),
  ].sort((a, b) => new Date(b.item.day).getTime() - new Date(a.item.day).getTime());
  return (
    <Stack>
      <PageHead title="Rewards" sub="Cashback that reached your cards and accounts, and what card offers say is on its way." />
      <StatRow items={[
        { label: "Credited so far", value: formatWhole(view.credited), sub: "All time", tone: view.credited > 0 ? "pos" : undefined },
        { label: "Credited this month", value: formatWhole(view.creditedMonth), sub: "Cashback credits" },
        { label: "Expected", value: formatWhole(view.expected), sub: "From card offers, not credited yet" },
        { label: "Expected this month", value: formatWhole(view.expectedMonth), sub: view.expectedPoints > 0 ? `and ${points(view.expectedPoints)}` : "Cash rewards" },
      ]} />
      <RefreshBar reload={rewards.reload} />
      <Grid split="left">
        <Panel title="By month" hint="Cashback credited in each of the last 12 months.">
          {months.length === 0 ? <StateMessage kind="empty" text="Nothing yet." /> : (
            <>
              <ColumnChart label="Cashback credited each month" items={months.map((line) => ({ label: formatMonthShort(line.label).split(" ")[0], value: line.credited, title: `${formatMonthShort(line.label)}: ${formatWhole(line.credited)} credited, ${formatWhole(line.expected)} expected` }))} />
              <RowList label="By month" rows={[...months].reverse().filter((line) => line.credited > 0 || line.expected > 0).map((line) => lineRow(line, true))} />
            </>
          )}
        </Panel>
        <Panel title="By card" hint="Credited is cashback that arrived. Expected is what an offer says a payment will earn; it counts as credited once it arrives.">
          {view.accounts.length === 0 ? <StateMessage kind="empty" text="Nothing yet." /> : <RowList label="By card" rows={view.accounts.map((line) => lineRow(line, false))} />}
        </Panel>
      </Grid>
      <Grid split="even">
        <Panel title="Activity" hint="Expected rewards from offers and the latest cashback credits, together.">
          {activity.length === 0 ? <StateMessage kind="empty" text="Nothing yet." /> : <RowList label="Reward activity" rows={activity.map(({ item, credited }) => activityRow(item, credited))} />}
        </Panel>
        <OffersPanel />
      </Grid>
    </Stack>
  );
}
