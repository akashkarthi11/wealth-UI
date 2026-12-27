"use client";

import { useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay, formatMoney, formatStamp } from "@/lib/format";
import { FD_PAYOUT_WORD, FREQUENCY_WORD, MONTHS } from "@/lib/interest";
import type { InterestAccountResult, InterestSource, InterestView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import InterestByDay from "./InterestByDay";
import InterestForm from "./InterestForm";
import styles from "./InterestPanel.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RefreshBar from "./RefreshBar";
import Stack from "./Stack";
import { ChevronIcon, PlusIcon } from "./icons";
import StateMessage from "./StateMessage";

const CASH_TYPES = ["savings", "current", "fixed_deposit"];

const accountLabel = (a: { bankName: string; accountName: string; maskedIdentifier: string | null }) =>
  `${a.bankName} · ${a.accountName}${a.maskedIdentifier ? ` ${a.maskedIdentifier}` : ""}`;

// How the interest of one account is paid, in words.
function paidText(s: InterestSource): string {
  if (s.kind === "fd") {
    if (s.creditFrequency == null || !FD_PAYOUT_WORD[s.fdPayout ?? ""]) return "deposit terms";
    return FD_PAYOUT_WORD[s.fdPayout ?? ""] + (s.fdPayout !== "cumulative" && s.payoutAccount ? ` into ${s.payoutAccount}` : "");
  }
  return FREQUENCY_WORD[s.creditFrequency ?? ""] ?? "not paid into the account";
}

function SourceCard({ s, busy, onEdit, onPause }: { s: InterestSource; busy: boolean; onEdit: () => void; onPause: () => void }) {
  // Folded: the account, its rate and what it earned. Open: the working-out lines and the buttons.
  const [open, setOpen] = useState(false);
  const fd = s.kind === "fd";
  const lines: string[] = [];
  const periodic = s.creditFrequency != null && MONTHS[s.creditFrequency] != null;
  const headline = fd ? s.periodAccrued ?? s.accruedMonth : periodic ? s.periodAccrued : s.accruedMonth;
  if (fd && s.fdPrincipal) {
    lines.push(`Deposit ${formatMoney(s.fdPrincipal)}${s.fdBookedOn ? ` · started ${formatDay(s.fdBookedOn)}` : ""}${s.fdMaturityOn ? ` · matures ${formatDay(s.fdMaturityOn)}` : ""}`);
  }
  if (s.paused) lines.push("Paused. Nothing is worked out until you turn it back on.");
  else if (fd && s.creditFrequency != null && s.fdPayout === "cumulative" && s.nextCredit) lines.push(`Earned so far ${formatMoney(s.periodAccrued)} · paid at maturity on ${formatDay(s.nextCredit)}`);
  else if (s.creditFrequency === "daily") lines.push(`This month so far ${formatMoney(s.accruedMonth)} · ${s.recordMode === "month" ? "one entry for the month" : "a new entry every day"}`);
  else if (s.nextCredit) lines.push(`This period so far ${formatMoney(s.periodAccrued)} · paid on ${formatDay(s.nextCredit)}${s.periodStart && s.periodEnd ? ` (${formatDay(s.periodStart)} – ${formatDay(s.periodEnd)})` : ""}`);
  else lines.push(`This month so far ${formatMoney(s.accruedMonth)}`);
  if (s.balance != null) lines.push(`Latest balance ${formatMoney(s.balance)}${s.balanceAsOf ? ` as of ${formatStamp(`${s.balanceAsOf}+05:30`)}` : ""}`);
  return (
    <article className={s.paused ? `${styles.card} ${styles.off}` : styles.card}>
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`interest-${s.accountId}`} onClick={() => setOpen((now) => !now)}>
        <span className={styles.main}>
          <b className={styles.name}>{accountLabel(s)}</b>
          <small className={styles.meta}>
            {[s.ratePercent != null ? `${s.ratePercent}% a year${s.own ? "" : " · bank rate"}` : "no rate yet", paidText(s), s.rateFrom ? `rate since ${formatDay(s.rateFrom)}` : "", fd && s.status === "pending_terms" ? "deposit terms incomplete" : ""].filter(Boolean).join(" · ")}
          </small>
        </span>
        <b className={styles.amount}>{formatMoney(headline)}</b>
        <span className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`} aria-hidden="true"><ChevronIcon /></span>
      </button>
      <div id={`interest-${s.accountId}`} className={styles.body} hidden={!open}>
      <div className={styles.lines}>
        {lines.map((line) => <p key={line}>{line}</p>)}
        <small>
          Last worked out {s.lastAccrual ? formatDay(s.lastAccrual) : "not yet"} · added as income {formatMoney(s.creditedTotal)}
          {fd ? "" : ` · uses a balance up to ${s.maxAgeDays ?? ""} days old`}
        </small>
        {fd && s.status === "pending_terms" ? <small className={styles.warn}>Deposit terms are incomplete: tap Edit to check the deposit amount, start date, maturity date and payout method.</small> : null}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.ghost} onClick={onEdit}>Edit</button>
        <button type="button" className={styles.ghost} onClick={onPause} disabled={busy}>{s.paused ? "Turn on" : "Pause"}</button>
      </div>
      </div>
    </article>
  );
}

// The interest screen: the by-day summary and chart, one card per account that earns interest, the accounts still to set up, and the interest added as income.
// The interest is worked out every night; here an account is set up (a step-by-step sheet) and paused or turned on again.
export default function InterestPanel() {
  const { data, loading, error, reload } = useApi<InterestView>(ENDPOINTS.interest.view);
  const [sheet, setSheet] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  if (loading && !data) return <StateMessage kind="loading" text="Loading your interest…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Interest could not be loaded."} onRetry={reload} />;
  const view: InterestView = data;
  const ready = view.unlinked.filter((u) => CASH_TYPES.includes(u.subtypeCode));

  // Pause or turn on: the settings are sent again as saved, only the pause changes (a deposit keeps its terms).
  async function pause(s: InterestSource) {
    setBusy(s.accountId);
    const body: Record<string, unknown> =
      s.kind === "fd"
        ? { accountId: s.accountId, paused: !s.paused, ...(s.payoutAccountId ? { payoutAccountId: s.payoutAccountId } : {}) }
        : { accountId: s.accountId, paused: !s.paused, creditFrequency: s.creditFrequency && FREQUENCY_WORD[s.creditFrequency] && s.creditFrequency !== "on_maturity" ? s.creditFrequency : "monthly", ...(s.creditAnchor ? { creditAnchor: s.creditAnchor } : {}) };
    const result = await apiPost<InterestAccountResult>(ENDPOINTS.interest.accountUpdate, body);
    setBusy("");
    if (!result.ok) {
      setNotice(result.error);
      return;
    }
    reload();
  }

  return (
    <Stack>
      <PageHead title="Interest" sub="Worked out every night from your latest balances, and added as income when the bank pays it.">
        <Button look="primary" onClick={() => setSheet("")}><PlusIcon />Add account</Button>
      </PageHead>
      <RefreshBar reload={reload} />
      {notice ? <StateMessage kind="empty" text={notice} /> : null}
      <InterestByDay view={view} />
      <Panel title="Interest on your accounts" hint="Your rate per year and how the bank pays it.">
        {view.sources.length === 0 ? <StateMessage kind="empty" text="No account earns interest here yet. Add a savings account with its rate per year." /> : null}
        <div className={styles.list}>
          {view.sources.map((s) => <SourceCard key={s.accountId} s={s} busy={busy === s.accountId} onEdit={() => setSheet(s.accountId)} onPause={() => pause(s)} />)}
        </div>
        {ready.length > 0 ? (
          <div className={styles.setup}>
            <span>Not set up yet:</span>
            {ready.map((u) => <button key={u.accountId} type="button" className={styles.chip} onClick={() => setSheet(u.accountId)}>+ {accountLabel(u)}</button>)}
          </div>
        ) : null}
      </Panel>
      {sheet !== null ? (
        <InterestForm
          key={sheet || "new"}
          view={view}
          accountId={sheet}
          onClose={() => setSheet(null)}
          onSaved={(result: InterestAccountResult) => {
            setSheet(null);
            setNotice(summary(result));
            reload();
          }}
        />
      ) : null}
    </Stack>
  );
}

// What the save did, in one line: the new rate, and what tonight's run will work out for the account.
function summary(result: InterestAccountResult): string {
  const parts = ["Saved."];
  if (result.created) parts.push("Interest is set up on this account.");
  else if (result.ratePercent != null && result.previousPercent != null) parts.push(`The rate is now ${result.ratePercent}% (was ${result.previousPercent}%) from ${result.rateFrom ?? "today"}.`);
  if (result.previewStatus === "paused") parts.push("The account is paused, so nothing is worked out for it.");
  else if (result.previewStatus === "no_rate") parts.push("No rate covers the days yet.");
  else if (result.previewStatus === "stale_balance") parts.push("Record a recent balance so the interest can be worked out (the latest one is too old).");
  else if (result.previewStatus === "pending_terms") parts.push("Fill in the deposit terms.");
  else if (result.previewRows > 0 && result.previewTotal != null) parts.push(`Tonight's run will add ${result.previewRows} day${result.previewRows === 1 ? "" : "s"} of interest, ${formatMoney(result.previewTotal)} in all.`);
  return parts.join(" ");
}
