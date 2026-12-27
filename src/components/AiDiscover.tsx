"use client";

import { useEffect, useState } from "react";

import { ENDPOINTS } from "@/lib/constants";
import { formatMoney, formatStamp } from "@/lib/format";
import type { DiscoverIdea, DiscoverList } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";

import styles from "./AiDiscover.module.css";
import Button from "./Button";
import Chip from "./Chip";
import Facts from "./Facts";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";
import { DebateArchive, Detail } from "./StockAdvisor";

const POLL_MS = 30000;

// How much to buy, for the signed-in user: whole shares from the suggested part of their own priced holdings.
function quantityText(idea: DiscoverIdea): string {
  if (idea.quantity === null) return `${idea.allocationPct}% of your shares`;
  if (idea.quantity === 0) return "Less than 1 share";
  return `${idea.quantity} ${idea.quantity === 1 ? "share" : "shares"}`;
}

function quantityHint(idea: DiscoverIdea): string {
  if (idea.quantity === null) return "No priced holdings to work a quantity from";
  if (idea.quantity === 0) return `One share costs more than ${idea.allocationPct}% of your holdings`;
  return `${idea.allocationPct}% of your holdings${idea.amount !== null ? `, about ${formatMoney(idea.amount)}` : ""}`;
}

function Idea({ idea, selected, onRead }: { idea: DiscoverIdea; selected: boolean; onRead: () => void }) {
  return (
    <li className={styles.idea} data-selected={selected ? "true" : undefined}>
      <Panel
        title={idea.symbol}
        hint={idea.company && idea.company !== idea.symbol ? idea.company : undefined}
        aside={<Chip tone="pos">BUY{idea.confidence !== null ? ` · ${idea.confidence}%` : ""}</Chip>}
      >
        <div className={styles.body}>
          <Facts
            items={[
              { label: "Buy at or below", value: formatMoney(idea.buyPrice) },
              { label: "How much", value: quantityText(idea), sub: quantityHint(idea) },
            ]}
          />
          {idea.reason ? <p className={styles.reason}>{idea.reason}</p> : null}
          {idea.risk ? <p className={styles.risk}>Biggest risk: {idea.risk}</p> : null}
          <div className={styles.foot}>
            <small className={styles.when}>Found {formatStamp(idea.foundAt)}. Stays listed until {formatStamp(idea.expiresAt)}.</small>
            <Button small look={selected ? "primary" : "plain"} onClick={onRead}>Read the debate</Button>
          </div>
        </div>
      </Panel>
    </li>
  );
}

// AI Discover: in free time the server goes through the Nifty Total Market (about 750 shares) for shares nobody holds, collects the evidence of one share at a time and has the Stock Advisor debate it. Only a share whose evidence is
// complete and whose debate ends in BUY is listed here, with when it was found, the price to buy at and how much; the search goes on until the wanted number is listed. This is the AI's view, not advice.
export default function AiDiscover() {
  const { data, loading, error, reload } = useApi<DiscoverList>(ENDPOINTS.advisor.discover);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    const timer = setInterval(whenVisible(reload), POLL_MS);
    return () => clearInterval(timer);
  }, [reload]);

  if (loading && !data) return <StateMessage kind="loading" text="Loading AI Discover…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "AI Discover could not be loaded."} onRetry={reload} />;
  const ideas = data.ideas ?? [];

  return (
    <Stack>
      <PageHead
        title="AI Discover"
        sub={`In free time the AI looks through the Nifty Total Market (about 750 shares) for shares nobody here holds, one at a time: it collects the evidence, then a Bull and a Bear analyst debate and a Chief Investment Officer decides. Only a share with complete evidence and a BUY decision is listed, up to ${data.wanted} at once. This is the AI's view, not advice: check it yourself before buying.`}
      >
        {data.examiningRunId ? <Button onClick={() => setSelected(data.examiningRunId ?? "")}>Watch the debate</Button> : null}
        <Button onClick={reload}>Refresh</Button>
      </PageHead>
      <StatRow
        items={[
          { label: "Found", value: `${ideas.length} of ${data.wanted}`, sub: <span role="status">{data.status}</span> },
          { label: "Looked at so far", value: data.universe > 0 ? `${data.examinedTotal} of ${data.universe}` : "–", sub: data.universe > 0 ? "Shares of the Nifty Total Market" : "The list of shares has not been read yet." },
          { label: "Looked at today", value: data.examinedToday, sub: data.lastExaminedAt ? `Last one finished ${formatStamp(data.lastExaminedAt)}` : undefined },
        ]}
      />
      {ideas.length === 0 ? (
        <StateMessage kind="empty" text="No share has passed yet. A share appears here only after its evidence is complete and its debate ends in BUY." />
      ) : (
        <ul className={styles.ideas}>
          {ideas.map((idea) => (
            <Idea key={idea.runId} idea={idea} selected={selected === idea.runId} onRead={() => setSelected(idea.runId)} />
          ))}
        </ul>
      )}
      {selected ? <Detail key={selected} runId={selected} /> : null}
      {selected ? (
        <div id="debate-archive">
          <DebateArchive key={selected} runId={selected} />
        </div>
      ) : null}
    </Stack>
  );
}
