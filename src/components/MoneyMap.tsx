"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { bankRoute, ROUTES } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import type { Account } from "@/lib/types";

import { compact } from "./DashboardShared";
import { plural } from "./fixes";
import styles from "./MoneyMap.module.css";
import Panel from "./Panel";

// At most this many tiles, and none smaller than its name and amount need (pixels).
const TILES = 9;
const MIN_W = 76;
const MIN_H = 66;
// The accounts named under the map; more than this are one link to Banks.
const LISTED = 8;

interface Tile {
  key: string;
  name: string;
  value: number;
  color: string;
  href: string;
}

interface Box extends Tile {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Splits a rectangle (in percent) into boxes whose areas match the values, largest first. `shape` is the rectangle's width over its height, so a box is cut across its longer side.
function layout(items: Tile[], x: number, y: number, w: number, h: number, shape: number, out: Box[] = []): Box[] {
  if (items.length === 1) {
    out.push({ ...items[0], x, y, w, h });
    return out;
  }
  const total = items.reduce((sum, item) => sum + item.value, 0);
  let before = 0;
  let cut = 0;
  while (cut < items.length - 1 && before + items[cut].value <= total / 2) before += items[cut++].value;
  if (cut === 0) {
    before = items[0].value;
    cut = 1;
  }
  const part = before / total;
  if (w * shape >= h) {
    layout(items.slice(0, cut), x, y, w * part, h, shape, out);
    layout(items.slice(cut), x + w * part, y, w * (1 - part), h, shape, out);
  } else {
    layout(items.slice(0, cut), x, y, w, h * part, shape, out);
    layout(items.slice(cut), x, y + h * part, w, h * (1 - part), shape, out);
  }
  return out;
}

// The largest accounts whose tiles all have room for their text; the others are named under the map, never drawn blank.
function drawn(items: Tile[], size: { w: number; h: number }): Box[] {
  for (let count = Math.min(items.length, TILES); count > 0; count--) {
    const boxes = layout(items.slice(0, count), 0, 0, 100, 100, size.w / size.h);
    if (count === 1 || boxes.every((b) => (b.w / 100) * size.w >= MIN_W && (b.h / 100) * size.h >= MIN_H)) return boxes;
  }
  return [];
}

// Where the money sits: every account that holds money as a tile sized by its balance (green invested, blue cash). Cards and loans are not drawn.
// Only rupee accounts are drawn, so the areas compare; an account in another currency is named under the map.
export default function MoneyMap({ accounts }: { accounts: Account[] }) {
  const box = useRef<HTMLDivElement>(null);
  // The map in pixels: its shape steers the cuts, and a tile says only what fits in it.
  const [size, setSize] = useState({ w: 780, h: 292 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) setSize({ w: rect.width, h: rect.height });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [accounts.length]);

  const held = accounts.filter((account) => (account.category === "CASA" || account.category === "INVESTMENT") && (account.balance ?? 0) > 0);
  const rupee = held.filter((account) => account.currency === "INR").sort((a, b) => (b.balance ?? 0) - (a.balance ?? 0));
  const other = held.length - rupee.length;
  const total = rupee.reduce((sum, account) => sum + (account.balance ?? 0), 0);
  const tiles: Tile[] = rupee.map((account) => ({
    key: account.id,
    name: account.accountName || account.bankName,
    value: account.balance ?? 0,
    color: account.category === "INVESTMENT" ? "var(--c1)" : "var(--c2)",
    href: account.category === "INVESTMENT" ? ROUTES.investments : bankRoute(account.id),
  }));
  const boxes = drawn(tiles, size);
  const rest = tiles.slice(boxes.length);
  const listed = rest.length > LISTED ? rest.slice(0, LISTED - 1) : rest;
  const more = rest.slice(listed.length);
  const key = (
    <span className={styles.key}>
      <i style={{ background: "var(--c1)" }} aria-hidden="true" />Invested
      <i style={{ background: "var(--c2)" }} aria-hidden="true" />Cash
    </span>
  );

  return (
    <Panel title="Where your money sits" aside={tiles.length > 0 ? key : undefined}>
      {tiles.length === 0 ? (
        <p className={styles.empty}>No balances to draw yet. An account appears here once it holds money.</p>
      ) : (
        <div ref={box} className={styles.map}>
          {boxes.map((tile) => {
            const share = total > 0 ? (tile.value / total) * 100 : 0;
            // A small tile drops its share.
            const w = (tile.w / 100) * size.w;
            const h = (tile.h / 100) * size.h;
            const fit = w < 120 || h < 96 ? styles.small : "";
            return (
              <Link
                key={tile.key}
                href={tile.href}
                className={`${styles.tile} ${fit}`}
                style={{ left: `${tile.x.toFixed(2)}%`, top: `${tile.y.toFixed(2)}%`, width: `${tile.w.toFixed(2)}%`, height: `${tile.h.toFixed(2)}%`, "--c": tile.color } as CSSProperties}
                title={`${tile.name}: ${formatMoney(tile.value)}, ${share.toFixed(1)}% of the map`}
                aria-label={`${tile.name}: ${formatMoney(tile.value)}, ${share.toFixed(0)}% of the map`}
              >
                <span>
                  <small>{tile.name}</small>
                  <span className={styles.value}><b>{compact(tile.value)}</b><em>{share < 1 ? "<1" : share.toFixed(0)}%</em></span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
      {rest.length > 0 ? (
        <ul className={styles.rest} aria-label="Smaller accounts">
          {listed.map((tile) => (
            <li key={tile.key}>
              <Link href={tile.href}>
                <i style={{ background: tile.color }} aria-hidden="true" />
                <span>{tile.name}</span>
                <b>{formatMoney(tile.value)}</b>
              </Link>
            </li>
          ))}
          {more.length > 0 ? (
            <li>
              <Link href={ROUTES.banks}>
                <i style={{ background: "var(--line-strong)" }} aria-hidden="true" />
                <span>{more.length} more</span>
                <b>{formatMoney(more.reduce((sum, tile) => sum + tile.value, 0))}</b>
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}
      {other > 0 ? <p className={styles.note}>{plural(other, "account in another currency is", "accounts in another currency are")} not drawn.</p> : null}
    </Panel>
  );
}
