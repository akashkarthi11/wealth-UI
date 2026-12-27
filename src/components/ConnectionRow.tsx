"use client";

import { ReactNode, useState } from "react";

import { ActiveSwitch } from "./ConnectionCard";
import styles from "./ConnectionCard.module.css";

// One connection in a list (Database, Cache, Event stream): name, address, state, its own Active / Inactive switch, and a panel that opens on click.
export interface ConnectionRowProps {
  id: string;
  name: string;
  note: string;
  value: string;
  statusText: string;
  up: boolean;
  enabled: boolean;
  switchEndpoint: string;
  switchBody?: Record<string, unknown>;
  offNote: string;
  onChanged: () => void;
  children?: ReactNode;
}

export default function ConnectionRow({ id, name, note, value, statusText, up, enabled, switchEndpoint, switchBody, offNote, onChanged, children }: ConnectionRowProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? styles.open : ""}>
      <div className={styles.head}>
        <button type="button" className={styles.summary} aria-expanded={open} aria-controls={id} onClick={() => setOpen((now) => !now)}>
          <span className={styles.name}>
            <b>{name}</b>
            <small>{note}</small>
          </span>
          <span className={styles.value}>{value}</span>
          <span className={`${styles.status} ${up ? styles.up : styles.down}`}>{statusText}</span>
          <span className={styles.edit}>{open ? "Close" : "Open"}</span>
        </button>
        <ActiveSwitch endpoint={switchEndpoint} name={name} enabled={enabled} extraBody={switchBody} offNote={offNote} onChanged={onChanged} />
      </div>
      <div id={id} hidden={!open}>{children}</div>
    </div>
  );
}
