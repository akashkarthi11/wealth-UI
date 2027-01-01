"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";

import Button from "./Button";
import Chip, { type ChipTone } from "./Chip";
import kit from "./Kit.module.css";
import Panel from "./Panel";
import styles from "./VideoAi.module.css";
import ticks from "./VideoCharacters.module.css";
import shared from "./VideoChannels.module.css";

const REFRESH_MS = 20000;
const HOURS_DEFAULT = 25;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9-]{2,49}$/;
const KEY = /^[A-Za-z0-9_-]{20,200}$/;

interface CloudRun { startedAt: string; endedAt: string; why: string; card: string; endedAs: string }
interface Cloud {
  account: string; hint: string; addedAt: string; hoursMax: number; video: boolean; state: "ready" | "starting" | "working" | "problem";
  note: string; usedMinutes: number; work: { title: string; part: number; parts: number } | null; run: CloudRun | null;
}
interface CloudAnswer { ok: boolean; note?: string | null; data?: { canLock?: boolean; hoursLimit?: number; cloud?: Cloud | null } }

const STATE: Record<Cloud["state"], { word: string; tone?: ChipTone }> = {
  ready: { word: "Ready" },
  starting: { word: "Starting", tone: "warn" },
  working: { word: "Working", tone: "pos" },
  problem: { word: "Needs you", tone: "neg" },
};

// The name alone, when the whole profile address or @name was pasted.
const nameFrom = (typed: string): string => (/kaggle\.com\//i.test(typed) ? typed.trim().replace(/^.*kaggle\.com\//i, "").replace(/[/?#].*$/, "") : typed.replace(/^\s*@/, ""));

const when = (at: string): string => (at ? `${formatDay(at.slice(0, 10))}, ${at.slice(11, 16)}` : "");
const hoursOf = (minutes: number): string => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

function runLine(run: CloudRun): string {
  const why = run.why === "test" ? "your test" : "a waiting part";
  if (!run.endedAt) return `Started ${when(run.startedAt)} for ${why}.`;
  const how = run.endedAs === "done" ? "stopped by itself" : run.endedAs;
  return `Last run: ${when(run.startedAt)} to ${run.endedAt.slice(11, 16)}, for ${why}${run.card ? ` · ${run.card}` : ""}${how ? ` · ${how}` : ""}`;
}

// Kaggle graphics: the owner's own Kaggle key, which the app uses to start a free graphics card when a video part waits.
export default function VideoRenderCloud({ onChange }: { onChange: () => void }) {
  const [answer, setAnswer] = useState<CloudAnswer["data"] | null>(null);
  const [failed, setFailed] = useState("");
  const [form, setForm] = useState<"" | "key" | "settings">("");
  const [account, setAccount] = useState("");
  const [key, setKey] = useState("");
  const [hours, setHours] = useState(HOURS_DEFAULT);
  const [video, setVideo] = useState(true);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}): Promise<boolean> => {
    const result = await apiPost<CloudAnswer>(ENDPOINTS.videoIdeas.renderCloud, { call: name, data });
    if (!result.ok || !result.data?.data) {
      if (name === "view") setFailed(result.error || "Kaggle graphics could not be loaded.");
      else setNote(result.error || "That did not work. Try again.");
      return false;
    }
    setFailed("");
    setAnswer(result.data.data);
    if (name !== "view") setNote(result.data.note || "");
    return result.data.ok;
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void call("view");
    const timer = setInterval(() => void call("view"), REFRESH_MS);
    return () => clearInterval(timer);
  }, [call]);

  async function run(name: string, data: Record<string, unknown> = {}): Promise<boolean> {
    setBusy(true);
    setNote("");
    const ok = await call(name, data);
    setBusy(false);
    setSure(false);
    onChange();
    return ok;
  }

  function open(which: "key" | "settings") {
    const cloud = answer?.cloud;
    setAccount(cloud?.account ?? "");
    setKey("");
    setHours(cloud?.hoursMax ?? HOURS_DEFAULT);
    setVideo(cloud?.video ?? true);
    setNote("");
    setSure(false);
    setForm(which);
  }

  // Kaggle's kaggle.json file pasted whole: its two values go to their boxes.
  function typeKey(value: string) {
    if (value.trim().startsWith("{")) {
      try {
        const file = JSON.parse(value) as { username?: unknown; key?: unknown };
        if (typeof file.key === "string") {
          if (typeof file.username === "string") setAccount(file.username);
          setKey(file.key);
          return;
        }
      } catch {
        // Not the whole file: kept as typed.
      }
    }
    setKey(value);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const ok = form === "key" ? await run("save", { account: account.trim(), key: key.trim(), hoursMax: hours, video }) : await run("settings", { hoursMax: hours, video });
    if (ok) {
      // The key leaves the page as soon as it is saved.
      setKey("");
      setForm("");
    }
  }

  if (!answer) return failed ? <Panel title="Kaggle graphics"><p className={kit.note} role="status">{failed}</p></Panel> : null;

  const cloud = answer.cloud ?? null;
  const limit = answer.hoursLimit ?? 30;
  const hoursOk = Number.isInteger(hours) && hours >= 1 && hours <= limit;
  const nameBad = account.trim() !== "" && !ACCOUNT.test(account.trim());
  const keyBad = key.trim() !== "" && !KEY.test(key.trim());
  const keyOk = ACCOUNT.test(account.trim()) && KEY.test(key.trim());
  const running = cloud ? cloud.state === "starting" || cloud.state === "working" : false;
  const state = cloud ? STATE[cloud.state] : null;

  return (
    <Panel title="Kaggle graphics" hint={cloud ? `${cloud.account} · key ends in ${cloud.hint} · added ${formatDay(cloud.addedAt.slice(0, 10))}` : undefined} aside={state ? <Chip tone={state.tone}>{state.word}</Chip> : undefined}>
      {!cloud && !form ? (
        <>
          <p className={kit.note}>Kaggle lends a free online graphics card for about 30 hours a week. With your Kaggle key, the app starts one by itself when a video part has waited 5 minutes for a laptop, and stops it 10 minutes after the last work.</p>
          <p className={`${kit.note} ${shared.after}`}>Use your own one Kaggle account. Kaggle is made for data work, so it may limit or close an account that renders video; that risk is on your Kaggle account.</p>
          {answer.canLock === false ? <p className={`${kit.note} ${shared.after}`}>The server cannot lock keys just now, so a key cannot be added.</p> : null}
          <p className={shared.actions}><Button look="primary" onClick={() => open("key")} disabled={busy || answer.canLock === false}>Add Kaggle key</Button></p>
        </>
      ) : null}
      {form ? (
        <form onSubmit={(event) => void save(event)} noValidate>
          {form === "key" ? (
            <div className={shared.grid}>
              <label className={shared.field}>
                <span className={kit.label}>Kaggle user name</span>
                <input className={kit.input} name="account" value={account} maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="asha-videos" onChange={(event) => setAccount(nameFrom(event.target.value))} />
                <small data-bad={nameBad}>{nameBad ? "A Kaggle user name has no spaces: only letters, numbers and dashes, 3 or more. It is the last part of your profile address, kaggle.com/your-name." : "The last part of your Kaggle profile address, kaggle.com/your-name."}</small>
              </label>
              <label className={shared.field}>
                <span className={kit.label}>Kaggle key</span>
                <input className={kit.input} name="kaggleKey" type="password" value={key} maxLength={200} autoComplete="new-password" spellCheck={false} onChange={(event) => typeKey(event.target.value)} />
                <small data-bad={keyBad}>{keyBad ? "A Kaggle key has no spaces: 20 or more letters and numbers. Paste it again." : "On Kaggle: your picture, Settings, API, Create new token. It is kept locked on the server and never shown again."}</small>
              </label>
            </div>
          ) : null}
          <div className={`${shared.grid} ${form === "key" ? shared.after : ""}`}>
            <label className={shared.field}>
              <span className={kit.label}>Most hours a week</span>
              <input className={kit.input} name="hoursMax" type="number" inputMode="numeric" min={1} max={limit} value={Number.isNaN(hours) ? "" : hours} onChange={(event) => setHours(event.target.valueAsNumber)} />
              <small data-bad={!hoursOk}>From 1 to {limit}. Kaggle stops at this many hours in 7 days.</small>
            </label>
            <p className={kit.note}>
              <label className={ticks.tick}><input type="checkbox" checked={video} disabled={busy} onChange={(event) => setVideo(event.target.checked)} /> Video render: start by itself when a part waits</label>
            </p>
          </div>
          <p className={shared.actions}>
            <Button look="primary" type="submit" disabled={busy || !hoursOk || (form === "key" && !keyOk)}>{busy ? "Saving…" : form === "key" ? "Save and check the key" : "Save"}</Button>
            <Button onClick={() => { setKey(""); setForm(""); }} disabled={busy}>Cancel</Button>
          </p>
        </form>
      ) : null}
      {cloud && !form ? (
        <>
          {cloud.state === "problem" && cloud.note ? <p className={kit.note}>{cloud.note} Your laptops go on working as before.</p> : null}
          {cloud.state === "working" ? <p className={kit.note}>{cloud.work ? `${cloud.work.title}: rendering part ${cloud.work.part} of ${cloud.work.parts}.` : "Waiting for a part."} It stops by itself 10 minutes after the last work.</p> : null}
          {cloud.state === "starting" ? <p className={kit.note}>Kaggle is starting. It shows in the laptops above as &quot;Kaggle graphics&quot; when it is ready, in a few minutes.</p> : null}
          {cloud.state === "ready" && cloud.note ? <p className={kit.note}>{cloud.note}</p> : null}
          <p className={`${kit.note} ${shared.after}`}>{hoursOf(cloud.usedMinutes)} of {cloud.hoursMax} hours used in the last 7 days · {cloud.video ? "starts by itself when a part waits" : "starts only with Test now"}</p>
          <progress className={ticks.bar} value={Math.min(cloud.usedMinutes, cloud.hoursMax * 60)} max={cloud.hoursMax * 60} aria-label={`Kaggle hours used: ${hoursOf(cloud.usedMinutes)} of ${cloud.hoursMax} hours`} />
          {cloud.run ? <p className={kit.note}>{runLine(cloud.run)}</p> : <p className={kit.note}>Not used yet. Test now starts Kaggle once, so you can see that it works.</p>}
          <p className={shared.actions}>
            {sure ? (
              <>
                <Button look="danger" onClick={() => void run("remove")} disabled={busy}>Yes, remove the key</Button>
                <Button look="quiet" onClick={() => setSure(false)} disabled={busy}>Keep it</Button>
              </>
            ) : (
              <>
                {running ? <Button look="danger" onClick={() => void run("stop")} disabled={busy}>Stop now</Button> : null}
                {cloud.state === "ready" ? <Button look="primary" onClick={() => void run("test")} disabled={busy}>{busy ? "Starting…" : "Test now"}</Button> : null}
                {running ? null : <Button onClick={() => open("key")} disabled={busy}>Replace key</Button>}
                {running ? null : <Button onClick={() => open("settings")} disabled={busy}>Hours</Button>}
                <Button look="quiet" onClick={() => setSure(true)} disabled={busy}>Remove</Button>
              </>
            )}
          </p>
          {sure ? <p className={`${kit.note} ${shared.after}`}>The key is deleted from the server and Kaggle is stopped at once. A part it has not finished goes to a laptop.</p> : null}
        </>
      ) : null}
      <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
    </Panel>
  );
}
