"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatMoney } from "@/lib/format";
import type { AccountsOverview, PeopleOverview, TransactionSummary } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";

import { fixesOf } from "./fixes";
import { BellIcon } from "./icons";
import styles from "./NotificationBell.module.css";

const REFRESH_MS = 60000;
// What is left to fix changes slowly and costs more to read, so it is read every five minutes.
const FIXES_REFRESH_MS = 300000;

// The bell at the top. Lend: how many people say they paid and wait for an answer, and who (read from the People list, kept in the cache on the server, one light call a minute). To complete your
// numbers: what is left to fix (balances not recorded, transactions with no account, bank alerts with no category, a deposit with no maturity date); each goes by itself once it is done.
// A user without the People screen gets an error from that list and only the fixes.
export default function NotificationBell() {
  const people = useApi<PeopleOverview>(ENDPOINTS.people.list);
  const accounts = useApi<AccountsOverview>(ENDPOINTS.accounts.list);
  const everything = useApi<TransactionSummary>(ENDPOINTS.transactions.summary);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const reloadPeople = people.reload;
  const reloadAccounts = accounts.reload;
  const reloadEverything = everything.reload;

  useEffect(() => {
    const timer = setInterval(whenVisible(reloadPeople), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reloadPeople]);

  useEffect(() => {
    const timer = setInterval(whenVisible(() => {
      reloadAccounts();
      reloadEverything();
    }), FIXES_REFRESH_MS);
    return () => clearInterval(timer);
  }, [reloadAccounts, reloadEverything]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!people.data && !accounts.data) return null;
  const repayments = people.data?.possibleRepayments ?? [];
  const waiting = people.data?.requests ?? [];
  const fixes = accounts.data ? fixesOf(accounts.data.banks.flatMap((bank) => bank.accounts), everything.data) : [];
  const count = waiting.length + repayments.length + fixes.length;

  return (
    <div className={styles.root} ref={root}>
      <button type="button" className={styles.button} onClick={() => setOpen((now) => !now)} aria-haspopup="true" aria-expanded={open} aria-label={`Notifications: ${count} waiting`}>
        <BellIcon />
        {count > 0 ? <span className={styles.badge} aria-hidden="true">{count > 9 ? "9+" : count}</span> : null}
      </button>
      {open ? (
        <div className={styles.panel} role="region" aria-label="Notifications">
          <p className={styles.heading}>Notifications</p>
          {count === 0 ? <p className={styles.empty}>Nothing waiting.</p> : null}
          {fixes.length > 0 ? <p className={styles.group}>{fixes.length === 1 ? "1 thing will make your numbers complete" : `${fixes.length} things will make your numbers complete`}</p> : null}
          {fixes.map((fix) => (
            <Link key={fix.key} href={fix.href} className={styles.item} onClick={() => setOpen(false)}>
              <b>{fix.title}</b>
              <small>{fix.detail}</small>
            </Link>
          ))}
          {repayments.length + waiting.length > 0 ? <p className={styles.group}>People</p> : null}
          {repayments.map((item) => (
            <Link key={item.transactionId} href={ROUTES.people} className={styles.item} onClick={() => setOpen(false)}>
              <b>Is {formatMoney(item.amount)} from {item.personName} a repayment?</b>
              <small>{[formatDay(item.day), `they owe ${formatMoney(item.owed)}`].join(" · ")}</small>
              <small className={styles.cta}>Answer on People ›</small>
            </Link>
          ))}
          {waiting.map((request) => (
            <Link key={request.id} href={ROUTES.people} className={styles.item} onClick={() => setOpen(false)}>
              <b>{request.name} says they paid {formatMoney(request.amount)}</b>
              <small>{[formatDay(request.paidOn), request.method, request.note].filter(Boolean).join(" · ")}</small>
              <small className={styles.cta}>Answer on People ›</small>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
