"use client";

import { useJobsStopped } from "@/lib/allJobs";

import styles from "./ConnectionCard.module.css";

// The On / Off chip of a job card; "Stopped" while the overall jobs switch is off.
export default function JobStatusChip({ enabled }: { enabled: boolean }) {
  const stopped = useJobsStopped();
  const on = enabled && !stopped;
  return <span className={`${styles.status} ${on ? styles.up : styles.down}`}>{stopped ? "Stopped" : enabled ? "On" : "Off"}</span>;
}
