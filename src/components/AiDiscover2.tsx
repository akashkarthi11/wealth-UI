"use client";

import { useEffect } from "react";

import { ENDPOINTS } from "@/lib/constants";
import { formatMoney, formatStamp, humanKey } from "@/lib/format";
import type { Discover2List, Discover2Note, Discover2Top } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";

import styles from "./AiDiscover2.module.css";
import Button from "./Button";
import Chip from "./Chip";
import Facts from "./Facts";
import Notice from "./Notice";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

const POLL_MS = 30000;

function fitText(item: Discover2Top): string {
  if (item.held) return "You already hold this share.";
  if (item.sameSectorHeld > 0) return `You hold ${item.sameSectorHeld} other ${item.sameSectorHeld === 1 ? "share" : "shares"} in this sector.`;
  return "You hold nothing in this sector yet.";
}

function Note({ note }: { note: Discover2Note }) {
  return (
    <li className={styles.note}>
      <span className={styles.noteHead}>
        <b>{note.label}</b>
        {note.available && note.score !== null ? <Chip tone="pos">{note.score}/10</Chip> : <Chip>Not available</Chip>}
      </span>
      {note.finding ? <span>{note.finding}</span> : null}
      {note.concern ? <small>Concern: {note.concern}</small> : null}
    </li>
  );
}

function Scenario({ label, text }: { label: string; text: string }) {
  if (!text) return null;
  return (
    <div className={styles.scenario}>
      <small>{label}</small>
      <span>{text}</span>
    </div>
  );
}

function Card({ item }: { item: Discover2Top }) {
  const notes = item.notes ?? [];
  return (
    <li className={styles.card}>
      <div className={styles.top}>
        <span className={styles.rank}>#{item.rank}</span>
        <span className={styles.name}>
          <b>{item.symbol}</b>
          <small>{item.name && item.name !== item.symbol ? item.name : ""}</small>
        </span>
        <span className={styles.price}>
          <small>{item.sector || "Sector not known"}</small>
          <b>{item.price !== null ? formatMoney(item.price) : "No price"}</b>
        </span>
      </div>
      {item.thesis ? <p className={styles.thesis}>{item.thesis}</p> : null}
      {item.financialEvidence?.length ? (
        <div>
          <h3 className={styles.h3}>Financial evidence</h3>
          <ul className={styles.bullets}>
            {item.financialEvidence.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {item.notAvailable?.length ? (
        <div>
          <h3 className={styles.h3}>Not available</h3>
          <ul className={styles.chips}>
            {item.notAvailable.map((line, i) => (
              <li key={i}><Chip tone="line">{line}</Chip></li>
            ))}
          </ul>
        </div>
      ) : null}
      {item.risks?.length ? (
        <div>
          <h3 className={styles.h3}>Risks</h3>
          <ul className={styles.bullets}>
            {item.risks.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <h3 className={styles.h3}>
          Scenarios <Chip tone="line">Illustrative</Chip>
        </h3>
        <div className={styles.scenarios}>
          <Scenario label="Bear" text={item.bear} />
          <Scenario label="Base" text={item.base} />
          <Scenario label="Bull" text={item.bull} />
        </div>
        {item.assumptions ? <p className={styles.muted}>Assumptions: {item.assumptions}</p> : null}
      </div>
      <Facts
        items={[
          { label: "Fair value", value: item.fairValue !== null ? formatMoney(item.fairValue) : "Not worked out" },
          { label: "Entry price", value: item.entryPrice !== null ? formatMoney(item.entryPrice) : "Not worked out" },
        ]}
      />
      <p className={styles.fit}>{fitText(item)}</p>
      {notes.length ? (
        <details className={styles.more}>
          <summary>How the 10 roles saw it</summary>
          <ul className={styles.notes}>
            {notes.map((note) => (
              <Note key={note.role} note={note} />
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  );
}

// AI Discover 2: a scan of the Nifty Total Market (about 750 shares). A rule screen picks a shortlist, ten research roles read each shortlisted share, and a manager ranks up to ten. Roles say "not available" for
// anything the stored evidence does not hold. This is the AI's view, not advice.
export default function AiDiscover2() {
  const { data, loading, error, reload } = useApi<Discover2List>(ENDPOINTS.discover2.list);

  useEffect(() => {
    const timer = setInterval(whenVisible(reload), POLL_MS);
    return () => clearInterval(timer);
  }, [reload]);

  if (loading && !data) return <StateMessage kind="loading" text="Loading AI Discover 2…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "AI Discover 2 could not be loaded."} onRetry={reload} />;
  const top = data.top ?? [];
  const shortlist = data.shortlist ?? [];

  return (
    <Stack>
      <PageHead
        title="AI Discover 2"
        sub="The AI scans the Nifty Total Market (about 750 shares). A rule screen picks a shortlist, ten research roles read each share, and a manager ranks up to ten. This is the AI's view, not advice: check it yourself before buying."
      >
        <Button onClick={reload}>Refresh</Button>
      </PageHead>
      {!data.agentReady ? <Notice tone="neg">The AI agent is not set up, so the research roles cannot run (Connections, ai-agent).</Notice> : null}
      <StatRow
        items={[
          { label: "Shares in the list", value: data.universe },
          { label: "With evidence", value: data.collected },
          { label: "Shortlisted", value: data.shortlisted },
          { label: "Researched", value: data.researched, sub: data.updatedAt ? `Updated ${formatStamp(data.updatedAt)}` : "No scan has finished yet" },
        ]}
      />
      <p className={styles.status} role="status">
        <Chip>{humanKey(data.status)}</Chip>
        {data.note ? <span>{data.note}</span> : null}
      </p>
      <Panel title="Top shares" hint="Up to 10. Fewer than 10 is normal: a share is listed only when it qualifies.">
        {top.length === 0 ? (
          <StateMessage kind="empty" text="Nothing qualified yet. The first list appears after the shortlist has been researched; fewer than 10 is normal." />
        ) : (
          <ul className={styles.cards}>
            {top.map((item) => (
              <Card key={item.symbol} item={item} />
            ))}
          </ul>
        )}
      </Panel>
      {shortlist.length > 0 ? (
        <Panel title="Shortlist" hint="Shares the rule screen kept for the research roles.">
          <RowList
            wrap
            label="Shortlist"
            rows={shortlist.map((stock) => ({ key: stock.symbol, title: stock.symbol, sub: [stock.sector, stock.note || humanKey(stock.status)].filter(Boolean).join(" · ") }))}
          />
        </Panel>
      ) : null}
    </Stack>
  );
}
