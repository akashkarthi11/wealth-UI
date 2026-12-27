"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { bankRoute } from "@/lib/constants";
import { formatDay, formatMoney, formatWhole } from "@/lib/format";
import type { Account } from "@/lib/types";

import CardFace from "./CardFace";
import styles from "./CardWallet.module.css";
import Facts from "./Facts";
import Meter from "./Meter";
import { hueOf } from "./Mono";
import Panel from "./Panel";

const NOT_SET = "Not set";

// The credit cards as a wallet: one card in front with its figures, the others behind it with their names showing.
export default function CardWallet({ cards, total }: { cards: Account[]; total: string }) {
  const [frontId, setFrontId] = useState("");
  const frontLink = useRef<HTMLAnchorElement>(null);
  // The tapped button is gone once its card is in front: the keyboard goes on from the card.
  useEffect(() => {
    if (frontId) frontLink.current?.focus({ preventScroll: true });
  }, [frontId]);
  const front = cards.find((card) => card.id === frontId) ?? cards[0];
  if (!front) return null;
  const behind = cards.filter((card) => card.id !== front.id);
  const used = front.creditLimit ? Math.round(((front.balance ?? 0) / front.creditLimit) * 100) : null;
  const due = (front.billedAmount ?? 0) > 0 && front.nextDueOn;
  return (
    <Panel title="Cards" hint={behind.length > 0 ? "Tap a card to bring it to the front." : undefined} aside={<b className={styles.total}>{total}</b>}>
      <div className={styles.stack}>
        {behind.map((card) => (
          <button key={card.id} type="button" className={styles.behind} style={{ ["--h" as string]: hueOf(card.accountName) }} onClick={() => setFrontId(card.id)}>
            <b>{card.accountName}</b>
            <span>{formatMoney(card.balance, card.currency)}</span>
          </button>
        ))}
        <Link ref={frontLink} href={bankRoute(front.id)} className={styles.front} aria-label={`Open ${front.accountName}, owed ${formatMoney(front.balance, front.currency)}`}>
          <CardFace name={front.accountName} kind={front.bankName} digits={front.maskedIdentifier} owed={formatMoney(front.balance, front.currency)}
            dateLabel={due ? "Due" : "Next bill"} date={formatDay(due ? front.nextDueOn : front.nextBillOn)} />
        </Link>
      </div>
      <div className={styles.figures}>
        <Facts items={[
          { label: "Billed", value: front.billedAmount === null ? NOT_SET : formatWhole(front.billedAmount) },
          { label: "Unbilled", value: front.unbilledAmount === null ? NOT_SET : formatWhole(front.unbilledAmount) },
          { label: "Limit used", value: used === null ? NOT_SET : `${used}%` },
        ]} />
        {used === null ? null : <Meter thin value={used} label={`${used}% of the limit used`} />}
      </div>
    </Panel>
  );
}
