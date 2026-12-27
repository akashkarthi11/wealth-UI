"use client";

import Link from "next/link";

import { ROUTES } from "@/lib/constants";
import type { AccountTotals } from "@/lib/types";

import { whole } from "./DashboardShared";
import styles from "./OwnOwe.module.css";
import Panel from "./Panel";

const BILL_HELP = "Billed: on a statement already issued. Unbilled: spent since the last statement.";

type Part = "casa" | "investment" | "liability";

// What you own and what you owe as two bars on one scale, then the net worth they leave. The parts are the ones the net worth is made of
// (cash and deposits + investments − amount owed); money people owe you is not in it, so it sits under the sum. `notes` puts a line beside a part.
export default function OwnOwe({ totals, notes, lent }: { totals: AccountTotals; notes?: Partial<Record<Part, string>>; lent?: number }) {
  const cash = Math.max(totals.casa, 0);
  const invested = Math.max(totals.investment, 0);
  const own = cash + invested;
  const owe = Math.max(totals.liability, 0);
  const scale = Math.max(own, owe) || 1;
  const split = (totals.billed ?? 0) > 0 || (totals.unbilled ?? 0) > 0 ? `Billed ${whole(totals.billed ?? 0)} · Unbilled ${whole(totals.unbilled ?? 0)}` : "";
  const share = own > 0 && owe > 0 ? (owe / own) * 100 : null;
  return (
    <Panel title="Own and owe">
      <div className={styles.body}>
        <p className={styles.row}><span>You own</span><b>{whole(totals.casa + totals.investment)}</b></p>
        <div className={styles.bar} role="img" aria-label={`What you own: investments ${Math.round((invested / scale) * 100)}%, cash and deposits ${Math.round((cash / scale) * 100)}% of the scale`}>
          {invested > 0 ? <i style={{ flex: invested, background: "var(--c1)" }} /> : null}
          {cash > 0 ? <i style={{ flex: cash, background: "var(--c2)" }} /> : null}
          {scale > own ? <u style={{ flex: scale - own }} /> : null}
        </div>
        <ul className={styles.key}>
          <li>
            <Link href={ROUTES.investments} className={styles.part}>
              <i style={{ background: "var(--c1)" }} aria-hidden="true" />
              <span>Investments{notes?.investment ? <small>{notes.investment}</small> : null}</span>
              <b>{whole(totals.investment)}</b>
            </Link>
          </li>
          <li>
            <Link href={ROUTES.banks} className={styles.part}>
              <i style={{ background: "var(--c2)" }} aria-hidden="true" />
              <span>Cash and deposits{notes?.casa ? <small>{notes.casa}</small> : null}</span>
              <b>{whole(totals.casa)}</b>
            </Link>
          </li>
        </ul>
        <p className={styles.row}><span>You owe</span><b>{whole(totals.liability)}</b></p>
        <div className={styles.bar} role="img" aria-label={`What you owe, on the same scale: ${Math.round((owe / scale) * 100)}%`}>
          {owe > 0 ? <i style={{ flex: owe, background: "var(--danger-fill)" }} /> : null}
          {scale > owe ? <u style={{ flex: scale - owe }} /> : null}
        </div>
        <ul className={styles.key}>
          <li>
            <Link href={ROUTES.banks} className={styles.part}>
              <i style={{ background: "var(--danger-fill)" }} aria-hidden="true" />
              <span>Cards and loans{notes?.liability ? <small>{notes.liability}</small> : null}</span>
              <b>{whole(totals.liability)}</b>
            </Link>
          </li>
          {split ? <li className={styles.note} title={BILL_HELP}>{split} <span aria-label={BILL_HELP}>(?)</span></li> : null}
        </ul>
        <p className={styles.net}><span>Net worth</span><b>{whole(totals.netWorth)}</b></p>
        <p className={styles.note}>Both bars use one scale.{share !== null ? ` What you owe is ${share < 1 ? "under 1" : Math.round(share)}% of what you own.` : ""}</p>
        {lent && lent > 0 ? (
          <Link href={ROUTES.people} className={styles.lent}>
            <span>People owe you<small>not counted above</small></span>
            <b>{whole(lent)}</b>
          </Link>
        ) : null}
      </div>
    </Panel>
  );
}
