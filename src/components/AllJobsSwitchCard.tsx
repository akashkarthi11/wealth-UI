"use client";

import { ENDPOINTS } from "@/lib/constants";
import { useAllJobs } from "@/lib/allJobs";

import styles from "./ConnectionCard.module.css";
import JobActiveSwitch from "./JobActiveSwitch";
import StateMessage from "./StateMessage";

// The overall jobs switch. Inactive: no job starts anything, whatever its own switch says; each job keeps its own switch for when this is switched on again.
export default function AllJobsSwitchCard() {
  const { data, loading, error, reload } = useAllJobs();

  if (loading && !data) return <div className={styles.item}><StateMessage kind="loading" text="Checking the overall jobs switch…" /></div>;
  if (error || !data) return <div className={styles.item}><StateMessage kind="error" text={error || "The overall jobs switch could not be loaded."} onRetry={reload} /></div>;

  return (
    <section className={styles.item}>
      <div className={styles.head}>
        <div className={styles.summary}>
          <span className={styles.name}>
            <b>All jobs</b>
            <small>The overall switch: off stops every job below, each keeps its own switch</small>
          </span>
          <span className={styles.value}>{data.enabled ? "Jobs run as set below" : "All jobs stopped"}</span>
          <span className={`${styles.status} ${data.enabled ? styles.up : styles.down}`}>{data.enabled ? "On" : "Off"}</span>
        </div>
        <JobActiveSwitch endpoint={ENDPOINTS.allJobs.update} enabled={data.enabled} current={{}} onChanged={reload} all />
      </div>
    </section>
  );
}
