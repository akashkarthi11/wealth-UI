"use client";

import { useState, type ReactNode } from "react";

import { angelOneSummary, growwSummary, indstocksSummary, upstoxSummary, zerodhaSummary, type ConnState } from "@/lib/connectionState";
import { ENDPOINTS } from "@/lib/constants";
import type { BrokerUserStatus, GrowwStatus, IndstocksStatus, UpstoxStatus, ZerodhaStatus } from "@/lib/types";
import { useApi, type ApiState } from "@/lib/useApi";

import AngelOneCard from "./AngelOneCard";
import cardStyles from "./ConnectionCard.module.css";
import ConnectionPanel from "./ConnectionPanel";
import FetchSchedule from "./FetchSchedule";
import GmailCard from "./GmailCard";
import { PlusIcon, UserIcon, UsersIcon } from "./icons";
import GrowwCard from "./GrowwCard";
import IndstocksCard from "./IndstocksCard";
import styles from "./ConnectionsTabs.module.css";
import ProvidersPanel from "./ProvidersPanel";
import SmsCard from "./SmsCard";
import PageHead from "./PageHead";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import UpstoxCard from "./UpstoxCard";
import ZerodhaCard from "./ZerodhaCard";

export type ConnectionsTab = "mine" | "common";

type BrokerId = "angel-one" | "zerodha" | "upstox" | "indstocks" | "groww";

// The member's brokers: one is shown once it is set up (or was just added); the rest wait behind Add a broker.
function Brokers() {
  const angel = useApi<BrokerUserStatus>(ENDPOINTS.broker.status);
  const zerodha = useApi<ZerodhaStatus>(ENDPOINTS.zerodha.status);
  const upstox = useApi<UpstoxStatus>(ENDPOINTS.upstox.status);
  const indstocks = useApi<IndstocksStatus>(ENDPOINTS.indstocks.status);
  const groww = useApi<GrowwStatus>(ENDPOINTS.groww.status);
  const [added, setAdded] = useState<BrokerId[]>([]);
  const [choosing, setChoosing] = useState(false);

  const states: Record<BrokerId, ConnState> = {
    "angel-one": angel.data ? angelOneSummary(angel.data).state : "none",
    zerodha: zerodha.data ? zerodhaSummary(zerodha.data).state : "none",
    upstox: upstox.data ? upstoxSummary(upstox.data).state : "none",
    indstocks: indstocks.data ? indstocksSummary(indstocks.data).state : "none",
    groww: groww.data ? growwSummary(groww.data).state : "none",
  };
  const lastAsk: Record<BrokerId, ApiState<unknown>> = { "angel-one": angel, zerodha, upstox, indstocks, groww };
  // A status call that failed keeps the broker visible, marked Needs attention, with a Retry.
  const failed = (id: BrokerId) => !lastAsk[id].data && !!lastAsk[id].error;
  const unavailable = (id: BrokerId, name: string) => (
    <ConnectionPanel title={name} hint="The status could not be checked just now." state="attention" action={null}>
      <StateMessage kind="error" text={lastAsk[id].error} onRetry={lastAsk[id].reload} />
    </ConnectionPanel>
  );
  const base: { id: BrokerId; name: string; card: ReactNode }[] = [
    { id: "angel-one", name: "Angel One", card: <AngelOneCard status={angel} /> },
    { id: "zerodha", name: "Zerodha", card: <ZerodhaCard status={zerodha} /> },
    { id: "upstox", name: "Upstox", card: <UpstoxCard status={upstox} /> },
    { id: "indstocks", name: "INDstocks", card: <IndstocksCard status={indstocks} /> },
    { id: "groww", name: "Groww", card: <GrowwCard status={groww} /> },
  ];
  // Market hours and interval are the one shared job; each broker adds why it is not fetching yet, and its own last fetch.
  const jobOn = angel.data?.jobOn ?? false;
  const minutes = angel.data?.intervalMinutes ?? 10;
  const schedule = (blocked: string | null, fetchAt: string | null, fetchNote: string | null) => <FetchSchedule jobOn={jobOn} minutes={minutes} blocked={blocked} fetchAt={fetchAt} fetchNote={fetchNote} />;
  const schedules: Record<BrokerId, ReactNode> = {
    "angel-one": angel.data ? schedule(angel.data.saved ? null : "save the full login first.", angel.data.fetchAt, angel.data.fetchNote) : null,
    zerodha: zerodha.data ? schedule(zerodha.data.signedIn ? null : "sign in to Zerodha for today first.", zerodha.data.fetchAt, zerodha.data.fetchNote) : null,
    upstox: upstox.data ? schedule(upstox.data.signedIn ? null : "sign in to Upstox for today first.", upstox.data.fetchAt, upstox.data.fetchNote) : null,
    indstocks: indstocks.data ? schedule(indstocks.data.tokenSet || indstocks.data.autoSignIn ? null : "save the token or the sign-in details first.", indstocks.data.fetchAt, indstocks.data.fetchNote) : null,
    groww: groww.data ? schedule(groww.data.tokenSet || groww.data.autoSignIn ? null : "save the API key and TOTP secret first.", groww.data.fetchAt, groww.data.fetchNote) : null,
  };
  const cards = base.map((one) => ({ ...one, card: failed(one.id) ? unavailable(one.id, one.name) : <>{one.card}{schedules[one.id]}</> }));
  const shown = cards.filter((one) => states[one.id] !== "none" || added.includes(one.id) || failed(one.id));
  const waiting = cards.filter((one) => !shown.includes(one));
  const loading = angel.loading || zerodha.loading || upstox.loading || indstocks.loading || groww.loading;
  const add = (id: BrokerId) => {
    setAdded((now) => [...now, id]);
    setChoosing(false);
  };

  return (
    <section className={styles.group} aria-labelledby="connections-brokers">
      <h2 id="connections-brokers" className={styles.groupTitle}>Brokers</h2>
      {shown.map((one) => <div key={one.id}>{one.card}</div>)}
      {!loading && shown.length === 0 ? <p className={styles.groupHint}>No broker is connected yet.</p> : null}
      {waiting.length > 0 ? (
        <div className={styles.add}>
          <button type="button" className={cardStyles.secondary} aria-expanded={choosing} onClick={() => setChoosing((now) => !now)}><PlusIcon /> Add a broker</button>
          {choosing ? (
            <div className={styles.choices} role="group" aria-label="Add a broker">
              {waiting.map((one) => <button key={one.id} type="button" className={cardStyles.secondary} onClick={() => add(one.id)}>{one.name}</button>)}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

// One Connections page. A member sees their own connections, no tabs: Email and SMS, then Brokers. An admin also gets Shared providers: the app-wide setup (the Google client, the third-party
// services and their keys); the BSS refuses those calls to anyone else.
export default function ConnectionsTabs({ isAdmin, initial = "mine" }: { isAdmin: boolean; initial?: ConnectionsTab }) {
  const [tab, setTab] = useState<ConnectionsTab>(isAdmin ? initial : "mine");
  return (
    <Stack>
      <PageHead title="Connections" sub="Where the app reads from: your mail, your phone's bank SMS and your brokers." />
      {isAdmin ? (
        <div className={styles.tabs} role="group" aria-label="Connections">
          <button type="button" className={`${styles.tab} ${tab === "mine" ? styles.tabOn : ""}`} aria-pressed={tab === "mine"} title="Your own accounts" onClick={() => setTab("mine")}>
            <UserIcon /> My connections
          </button>
          <button type="button" className={`${styles.tab} ${tab === "common" ? styles.tabOn : ""}`} aria-pressed={tab === "common"} title="Shared by the whole app" onClick={() => setTab("common")}>
            <UsersIcon /> Shared providers
          </button>
        </div>
      ) : null}
      {tab === "mine" ? (
        <>
          <section className={styles.group} aria-labelledby="connections-email-sms">
            <h2 id="connections-email-sms" className={styles.groupTitle}>Email and SMS</h2>
            <GmailCard />
            <SmsCard isAdmin={isAdmin} />
          </section>
          <Brokers />
        </>
      ) : (
        <Stack><ProvidersPanel /></Stack>
      )}
    </Stack>
  );
}
