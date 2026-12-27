"use client";

import { Fragment, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { AdvisorList, AdvisorPrediction, AdvisorRun, AdvisorScorecard, AdvisorStock } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";

import cardStyles from "./ConnectionCard.module.css";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import styles from "./StockAdvisor.module.css";

const POLL_MS = 4000;
const STATUS_LABEL: Record<string, string> = { queued: "Queued", running: "Running", completed: "Done", failed: "Failed", partially_completed: "Stopped part way" };

function decisionClass(decision: string | null): string {
  if (decision === "BUY") return styles.buy;
  if (decision === "SELL") return styles.sell;
  if (decision === "HOLD") return styles.hold;
  return styles.none;
}

const active = (status: string | null, running: boolean) => running || status === "running" || status === "queued";

function confidenceClass(confidence: number): string {
  if (confidence >= 70) return styles.confidenceHigh;
  if (confidence >= 40) return styles.confidenceMedium;
  return styles.confidenceLow;
}

// The CIO's summary runs its sections (decision, main reason, biggest risk, missing evidence, change conditions)
// together in one paragraph; pull each labelled section back out so it can be shown as its own row with its own icon.
const SUMMARY_SECTION_LABELS = ["Main reason:", "Biggest risk:", "Missing evidence:", "This decision changes if:"];
const SUMMARY_SECTION_SPLIT = new RegExp(`(${SUMMARY_SECTION_LABELS.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);

interface SummaryParts {
  reason: string | null;
  missingEvidence: string[];
  changesIf: string | null;
}

function parseSummary(summary: string | null): SummaryParts {
  const empty: SummaryParts = { reason: null, missingEvidence: [], changesIf: null };
  if (!summary) return empty;
  const parts = summary.split(SUMMARY_SECTION_SPLIT);
  const byLabel: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 2) {
    byLabel[parts[i]] = (parts[i + 1] ?? "").trim();
  }
  const missingEvidence = byLabel["Missing evidence:"];
  return {
    reason: byLabel["Main reason:"] || null,
    missingEvidence: missingEvidence ? missingEvidence.split(";").map((item) => item.trim()).filter(Boolean) : [],
    changesIf: byLabel["This decision changes if:"] || null,
  };
}

const SECTION_ICONS = {
  reason: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx={12} cy={12} r={9} /><line x1={12} y1={8} x2={12} y2={13} /><circle cx={12} cy={16.3} r={0.6} fill="currentColor" stroke="none" /></svg>,
  risk: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 2 2 20h20L12 2z" /><line x1={12} y1={9} x2={12} y2={14} /><circle cx={12} cy={17} r={0.6} fill="currentColor" stroke="none" /></svg>,
  evidence: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1={9} y1={13} x2={15} y2={13} /><line x1={9} y1={17} x2={15} y2={17} /></svg>,
  threshold: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 17l6-6 4 4 8-8" /><polyline points="21 3 21 9 15 9" /></svg>,
};

function Row({ row, busy, canRun, selected, onRun, onRead }: { row: AdvisorStock; busy: boolean; canRun: boolean; selected: boolean; onRun: () => void; onRead: () => void }) {
  const going = active(row.status, row.running);
  const label = row.status === null ? "Run" : row.status === "completed" ? "Run again" : going ? "Running…" : "Continue";
  const openable = Boolean(row.runId);
  return (
    <li
      className={`${styles.row} ${selected ? styles.selected : ""} ${openable ? styles.rowOpenable : ""}`}
      onClick={openable ? onRead : undefined}
      onKeyDown={openable ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onRead(); } } : undefined}
      role={openable ? "button" : undefined}
      tabIndex={openable ? 0 : undefined}
    >
      <span className={styles.stock}>
        <b><span className={`${styles.statusDot} ${going ? styles.statusDotRunning : styles.statusDotDone}`} aria-hidden="true" />{row.symbol}</b>
        <small>{row.company && row.company !== row.symbol ? row.company : ""}</small>
      </span>
      <span className={styles.cell} data-label="Status">
        {row.status === null ? "Not run yet" : STATUS_LABEL[row.status] ?? row.status}
        {going ? <small> · step {Math.min(row.step + 1, row.totalSteps)} of {row.totalSteps}</small> : null}
        {row.runAt && !going ? <small> · {formatDay(row.runAt)}</small> : null}
      </span>
      <span className={`${styles.badge} ${decisionClass(row.decision)}`}>{row.decision ?? "—"}</span>
      <span className={styles.actions} onClick={(event) => event.stopPropagation()}>
        {canRun ? <button type="button" className={cardStyles.primary} onClick={onRun} disabled={busy || (going && row.running)}>{label}</button> : null}
      </span>
      {row.confidence !== null ? (
        <span className={styles.confidence}>
          Confidence <b>{row.confidence}%</b>
          <span className={styles.confidenceTrack}><span className={`${styles.confidenceFill} ${confidenceClass(row.confidence)}`} style={{ width: `${row.confidence}%` }} /></span>
        </span>
      ) : null}
      {row.evidenceTags && row.evidenceTags.length > 0 ? (
        <span className={styles.evidence}>
          {row.evidenceTags.map((tag) => (
            <span key={tag.label} className={`${styles.evidenceTag} ${tag.present ? "" : styles.evidenceMissing}`}>
              {tag.label.replace(/_/g, " ")} {tag.present ? "✓" : "— missing"}
            </span>
          ))}
        </span>
      ) : null}
      {row.lastError && row.status !== "completed" ? <small className={styles.error}>Last problem: {row.lastError}{canRun && !going ? " It stopped there; press Continue to try again." : ""}</small> : null}
    </li>
  );
}

// One run with its saved debate; also shown on the AI Discover screen.
export function Detail({ runId }: { runId: string }) {
  const { data, loading, error, reload } = useApi<AdvisorRun>(ENDPOINTS.advisor.detail, { runId });
  const going = data ? active(data.status, data.running) : false;
  useEffect(() => {
    if (!going) return;
    const timer = setInterval(whenVisible(reload), POLL_MS);
    return () => clearInterval(timer);
  }, [going, reload]);

  if (loading && !data) return <StateMessage kind="loading" text="Loading the debate…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The run could not be loaded."} onRetry={reload} />;
  if (data.note) return <StateMessage kind="empty" text={data.note} />;
  const messages = data.messages ?? [];
  return (
    <Panel
      title={`${data.symbol}${data.company && data.company !== data.symbol ? ` · ${data.company}` : ""}`}
      hint={going ? `Debate in progress: ${messages.length} of ${data.totalSteps} messages saved. This page updates by itself.` : data.decision ? `Decision: ${data.decision}.` : "No decision yet."}
      aside={
        <span className={styles.actions}>
          {data.decision ? <span className={`${styles.badge} ${decisionClass(data.decision)}`}>{data.decision}</span> : null}
          <button type="button" className={cardStyles.secondary} onClick={reload}>Refresh</button>
        </span>
      }
    >
      {data.summary ? (() => {
        const parts = parseSummary(data.summary);
        return (
          <div className={styles.verdict}>
            {parts.reason ? (
              <div className={`${styles.verdictSection} ${styles.sectionReason}`}>
                <span className={styles.sectionIcon} aria-hidden="true">{SECTION_ICONS.reason}</span>
                <div className={styles.sectionBody}>
                  <div className={styles.sectionLabel}>Main reason</div>
                  <p className={styles.sectionText}>{parts.reason}</p>
                </div>
              </div>
            ) : null}
            {data.biggestRisk ? (
              <div className={`${styles.verdictSection} ${styles.sectionRisk}`}>
                <span className={styles.sectionIcon} aria-hidden="true">{SECTION_ICONS.risk}</span>
                <div className={styles.sectionBody}>
                  <div className={styles.sectionLabel}>Biggest risk</div>
                  <p className={styles.sectionText}>{data.biggestRisk}</p>
                </div>
              </div>
            ) : null}
            {parts.missingEvidence.length > 0 ? (
              <div className={`${styles.verdictSection} ${styles.sectionEvidence}`}>
                <span className={styles.sectionIcon} aria-hidden="true">{SECTION_ICONS.evidence}</span>
                <div className={styles.sectionBody}>
                  <div className={styles.sectionLabel}>Missing evidence</div>
                  <ul className={styles.sectionList}>
                    {parts.missingEvidence.map((item, index) => <li key={index}>{item}</li>)}
                  </ul>
                </div>
              </div>
            ) : null}
            {parts.changesIf ? (
              <div className={`${styles.verdictSection} ${styles.sectionThreshold}`}>
                <span className={styles.sectionIcon} aria-hidden="true">{SECTION_ICONS.threshold}</span>
                <div className={styles.sectionBody}>
                  <div className={styles.sectionLabel}>This decision changes if</div>
                  <p className={`${styles.sectionText} ${styles.muted}`}>{parts.changesIf}</p>
                </div>
              </div>
            ) : null}
          </div>
        );
      })() : null}
      {data.lastError && data.status !== "completed" ? <p className={styles.error}>Last problem: {data.lastError}</p> : null}
      {messages.length > 0 ? (
        <a href="#debate-archive" className={styles.archiveLink}>View full debate ({messages.length} {messages.length === 1 ? "message" : "messages"}) ↓</a>
      ) : null}
    </Panel>
  );
}

// The full round-by-round debate for whichever run is selected, kept in its own section below the stock list
// (rather than inline) so clicking a row never balloons that row's height; jumped to from Detail's "View full debate" link.
export function DebateArchive({ runId }: { runId: string }) {
  const { data, loading, error, reload } = useApi<AdvisorRun>(ENDPOINTS.advisor.detail, { runId });
  const going = data ? active(data.status, data.running) : false;
  useEffect(() => {
    if (!going) return;
    const timer = setInterval(whenVisible(reload), POLL_MS);
    return () => clearInterval(timer);
  }, [going, reload]);

  if (loading && !data) return null;
  if (error || !data || data.note) return null;
  const messages = data.messages ?? [];
  if (messages.length === 0) return null;

  return (
    <Panel
      title={`Debate transcript — ${data.symbol}${data.company && data.company !== data.symbol ? ` · ${data.company}` : ""}`}
      hint={`${messages.length} ${messages.length === 1 ? "message" : "messages"}${going ? " · the debate is still going; this updates by itself." : "."}`}
    >
      <ol className={styles.messages}>
        {messages.map((message) => (
          <li key={message.sequenceNo} className={styles.message}>
            <div className={styles.messageHead}>
              <b>{message.speaker}</b>
              <small>{message.messageType.replace(/_/g, " ")} · round {message.roundNo}</small>
              {message.position ? <span className={`${styles.badge} ${decisionClass(message.position)}`}>{message.position}</span> : null}
            </div>
            <p>{message.summary}</p>
            <details>
              <summary>Full argument</summary>
              <p className={styles.full}>{message.text}</p>
              {message.model ? <small>Model: {message.model}</small> : null}
            </details>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

const OUTCOME_LABEL: Record<string, string> = { outperformed: "Stock rose", underperformed: "Stock fell", in_line: "Stock held", invalid: "No price found nearby" };

function outcomeText(row: AdvisorPrediction): string {
  if (!row.judged) return row.outcome === "invalid" ? "No price found nearby" : "Waiting";
  const pct = row.stockReturnPct === null ? "" : ` (${row.stockReturnPct > 0 ? "+" : ""}${row.stockReturnPct.toFixed(1)}%)`;
  return `${OUTCOME_LABEL[row.outcome ?? ""] ?? row.outcome}${pct}`;
}

const CALL_STATUS: Record<string, { cls: string; label: string }> = {
  right: { cls: "statusRight", label: "Right" },
  wrong: { cls: "statusWrong", label: "Wrong" },
  invalid: { cls: "statusInvalid", label: "No price found" },
  waiting: { cls: "statusWaiting", label: "Waiting" },
};

function callStatus(row: AdvisorPrediction): keyof typeof CALL_STATUS {
  if (!row.judged) return row.outcome === "invalid" ? "invalid" : "waiting";
  return row.correct ? "right" : "wrong";
}

// One row per stock: its calls as a left-to-right (oldest to newest) sequence of status dots, so a run of green or red
// reads as a track record at a glance instead of as repeated "Waiting" lines.
function CallsGrid({ calls }: { calls: AdvisorPrediction[] }) {
  const byTicker = new Map<string, AdvisorPrediction[]>();
  for (const row of calls) {
    const list = byTicker.get(row.ticker);
    if (list) list.push(row);
    else byTicker.set(row.ticker, [row]);
  }
  return (
    <div className={styles.tickerGrid}>
      <div className={styles.legend}>
        {Object.values(CALL_STATUS).map((status) => (
          <span key={status.label} className={styles.legendItem}>
            <span className={`${styles.dot} ${styles[status.cls]}`} aria-hidden="true" />
            {status.label}
          </span>
        ))}
      </div>
      {[...byTicker.entries()].map(([ticker, rows]) => (
        <div key={ticker} className={styles.tickerRow}>
          <span className={styles.tickerLabel}>{ticker}</span>
          <span className={styles.dotSeq}>
            {[...rows].reverse().map((row, index) => {
              const status = CALL_STATUS[callStatus(row)];
              const title = `${row.action} · ${formatDay(row.asOf)} · ${row.horizonDays}-day check: ${outcomeText(row)}`;
              return (
                <span key={index} className={`${styles.dot} ${styles[status.cls]}`} title={title} aria-label={title}>
                  {row.action[0]}
                </span>
              );
            })}
          </span>
        </div>
      ))}
    </div>
  );
}

function ScorecardGroups({ title, groups }: { title: string; groups: { label: string; judged: number; correct: number }[] }) {
  if (groups.length === 0) return null;
  return (
    <div className={styles.scoreGroups}>
      <small>{title}</small>
      {groups.map((group) => {
        const share = group.judged === 0 ? 0 : Math.round((100 * group.correct) / group.judged);
        return (
          <span key={group.label} className={styles.barRow}>
            <span className={styles.barLabel}>{group.label}</span>
            <span className={styles.barTrack}><span className={styles.barFill} style={{ width: `${share}%` }} /></span>
            <span className={styles.barValue}>{group.judged === 0 ? "—" : `${share}%`} <small>{group.correct}/{group.judged}</small></span>
          </span>
        );
      })}
    </div>
  );
}

// How the Stock Advisor's past BUY/HOLD/SELL calls have turned out, judged against the stock's own move (30 and 90 days later; no index price is stored, so there is no NIFTY50 comparison yet).
// A call too recent to have reached its horizon is "Waiting"; one the daily job could never match to a stored price is "No price found nearby".
function Scorecard() {
  const { data, loading, error, reload } = useApi<AdvisorScorecard>(ENDPOINTS.advisor.scorecard);

  if (loading && !data) return <StateMessage kind="loading" text="Loading the scorecard…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The scorecard could not be loaded."} onRetry={reload} />;
  const total = data.judged + data.pending + data.invalid;
  if (total === 0) return null;
  const sharePct = data.judged === 0 ? null : Math.round((100 * data.correct) / data.judged);
  const segments: { key: keyof typeof CALL_STATUS; count: number }[] = [
    { key: "right", count: data.correct },
    { key: "wrong", count: data.judged - data.correct },
    { key: "invalid", count: data.invalid },
    { key: "waiting", count: data.pending },
  ].filter((segment) => segment.count > 0);

  return (
    <Panel
      title="How the calls turned out"
      hint="Each BUY, HOLD or SELL is checked 30 and 90 days later against the stock's own price move: more than 5% up or down counts as BUY or SELL being right, and staying within that band counts as HOLD being right."
      aside={<button type="button" className={cardStyles.secondary} onClick={reload}>Refresh</button>}
    >
      <div className={styles.headline}>
        <strong>{sharePct === null ? "—" : `${sharePct}%`}</strong>
        <small>{data.judged === 0 ? `No call has reached its horizon yet, out of ${total}` : `of ${data.judged} judged calls were right, out of ${total} total`}</small>
      </div>
      <div className={styles.figureBar}>
        {segments.map((segment) => (
          <span
            key={segment.key}
            className={`${styles.figureSeg} ${styles[CALL_STATUS[segment.key].cls]}`}
            style={{ width: `${(100 * segment.count) / total}%` }}
            title={`${CALL_STATUS[segment.key].label}: ${segment.count}`}
          >
            {(100 * segment.count) / total >= 8 ? segment.count : ""}
          </span>
        ))}
      </div>
      <div className={styles.legend}>
        {segments.map((segment) => (
          <span key={segment.key} className={styles.legendItem}>
            <span className={`${styles.dot} ${styles[CALL_STATUS[segment.key].cls]}`} aria-hidden="true" />
            {CALL_STATUS[segment.key].label} ({segment.count})
          </span>
        ))}
      </div>
      <div className={styles.scoreCols}>
        <ScorecardGroups title="Right by decision" groups={data.byAction} />
        <ScorecardGroups title="Right by debate length" groups={data.byDebateLength} />
      </div>
      <CallsGrid calls={data.calls} />
      <details className={styles.callsList}>
        <summary>View as list ({data.calls.length})</summary>
        <ul className={styles.calls}>
          {data.calls.map((row, index) => (
            <li key={`${row.ticker}-${row.asOf}-${row.horizonDays}-${index}`} className={`${styles.call} ${row.judged ? (row.correct ? styles.callRight : styles.callWrong) : styles.callWait}`}>
              <span className={styles.stock}>
                <b>{row.ticker}</b>
                <small>{formatDay(row.asOf)} · {row.horizonDays} days · {row.totalSteps}-step debate</small>
              </span>
              <span className={`${styles.badge} ${decisionClass(row.action)}`}>{row.action}</span>
              <span className={styles.cell}>
                <span>{outcomeText(row)}</span>
                {row.referencePrice !== null ? <small>{formatMoney(row.referencePrice)}{row.observedPrice !== null ? ` → ${formatMoney(row.observedPrice)}` : ""}</small> : null}
              </span>
              <span className={`${styles.callVerdict} ${row.judged ? (row.correct ? styles.verdictRight : styles.verdictWrong) : styles.verdictWait}`}>{row.judged ? (row.correct ? "Right" : "Wrong") : "Waiting"}</span>
            </li>
          ))}
        </ul>
      </details>
    </Panel>
  );
}

// The Stock Advisor: the same list for every user, every stock anyone holds, with the AI debate on it (an admin may also run one by hand; a stock someone adds is run by itself). A Bull and a Bear analyst
// argue over eight rounds (stored evidence, two web research rounds on Google News, cross-examination, rebuttal, fact-check, evidence challenge, final positions), then a Chief Investment Officer gives BUY, HOLD, SELL or DATA REQUIRED. The debate runs on the server (the AI agent reads the evidence and saves every step); this screen asks where it is while it runs, and a reloaded page finds it again.
export default function StockAdvisor() {
  const list = useApi<AdvisorList>(ENDPOINTS.advisor.list);
  const reloadList = list.reload;
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState("");
  const anyActive = (list.data?.stocks ?? []).some((row) => active(row.status, row.running));

  useEffect(() => {
    if (!anyActive) return;
    const timer = setInterval(whenVisible(reloadList), POLL_MS);
    return () => clearInterval(timer);
  }, [anyActive, reloadList]);

  async function runAll() {
    setBusy("all");
    setNotice("");
    const result = await apiPost<AdvisorList>(ENDPOINTS.advisor.runAll);
    setBusy("");
    if (!result.ok || !result.data) {
      setNotice(result.error);
      return;
    }
    const going = result.data.stocks.filter((row) => row.running).length;
    setNotice(
      !result.data.agentReady
        ? "The AI agent is not set up yet. Add it in Connections first."
        : going > 0
          ? `${going} ${going === 1 ? "stock is" : "stocks are"} running or queued. Each takes a few minutes; this page updates by itself.`
          : "Nothing to start: every stock has already been debated today.",
    );
    reloadList();
  }

  async function run(symbol: string) {
    setBusy(symbol);
    setNotice("");
    const result = await apiPost<AdvisorRun>(ENDPOINTS.advisor.run, { symbol });
    setBusy("");
    if (!result.ok || !result.data) {
      setNotice(result.error);
      return;
    }
    if (result.data.note) {
      setNotice(result.data.note);
    } else if (result.data.runId) {
      setSelected(result.data.runId);
    }
    reloadList();
  }

  if (list.loading && !list.data) return <StateMessage kind="loading" text="Loading the stocks…" />;
  if (list.error || !list.data) return <StateMessage kind="error" text={list.error || "The Stock Advisor could not be loaded."} onRetry={reloadList} />;
  const stocks = list.data.stocks;
  const canRun = list.data.canRun;

  return (
    <Stack>
      <Panel
        page
        title="Stock Advisor"
        hint={`An AI debate on every stock anyone holds, the same for all users: a Bull and a Bear analyst argue from the stored evidence, then a Chief Investment Officer decides. A stock whose evidence is not complete gets DATA REQUIRED and no debate. A stock someone adds is collected and debated by itself.${list.data.canRun ? " Run all stocks queues every stock, one after another (about 4 minutes for each stock with complete evidence)." : ""}`}
        aside={
          <span className={styles.actions}>
            {list.data.canRun ? <button type="button" className={cardStyles.primary} onClick={() => void runAll()} disabled={busy !== "" || !list.data.agentReady}>{busy === "all" ? "Starting…" : "Run all stocks"}</button> : null}
            <button type="button" className={cardStyles.secondary} onClick={reloadList}>Refresh</button>
          </span>
        }
      >
        {!list.data.agentReady ? <p className={styles.error}>{list.data.canRun ? "The AI agent is not set up yet. Add the provider ai-agent in Connections (its address and key) and turn it on." : "The AI agent is not set up yet, so no new debate can run."}</p> : null}
        {notice ? <p className={styles.note} role="status">{notice}</p> : null}
        {stocks.length === 0 ? (
          <StateMessage kind="empty" text="No Indian shares are held by anyone yet." />
        ) : (
          <ul className={styles.list}>
            <li className={styles.head} aria-hidden="true">
              <span>Stock</span>
              <span>Latest run</span>
              <span>Decision</span>
              <span />
            </li>
            {stocks.map((row) => (
              <Fragment key={row.symbol}>
                <Row row={row} busy={busy !== ""} canRun={canRun} selected={selected !== "" && selected === row.runId} onRun={() => void run(row.symbol)} onRead={() => setSelected(selected === row.runId ? "" : (row.runId ?? ""))} />
                {selected && selected === row.runId ? (
                  <li className={styles.inlineDetail}>
                    <Detail key={selected} runId={selected} />
                  </li>
                ) : null}
              </Fragment>
            ))}
          </ul>
        )}
      </Panel>
      {selected ? (
        <div id="debate-archive">
          <DebateArchive key={selected} runId={selected} />
        </div>
      ) : null}
      <Scorecard />
    </Stack>
  );
}
