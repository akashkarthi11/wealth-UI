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
import own from "./VideoRenderCloud.module.css";

const REFRESH_MS = 20000;
const HOURS_DEFAULT = 25;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9-]{2,49}$/;
const KEY = /^[A-Za-z0-9_-]{20,200}$/;
const PERSON = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,29}$/u;

interface CloudRun { startedAt: string; endedAt: string; why: string; card: string; endedAs: string }
// id and person are missing only while the server is older than this screen.
interface Cloud {
  id?: string; person?: string; account: string; hint: string; addedAt: string; hoursMax: number; video: boolean; state: "ready" | "starting" | "working" | "problem";
  note: string; usedMinutes: number; work: { title: string; part: number; parts: number } | null; run: CloudRun | null;
}
interface CloudAnswer { ok: boolean; note?: string | null; data?: { canLock?: boolean; hoursLimit?: number; most?: number; cloud?: Cloud | null; clouds?: Cloud[] } }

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

// Kaggle graphics: Kaggle keys, one per person's account, which the app uses to start free graphics cards when video parts wait.
export default function VideoRenderCloud({ onChange }: { onChange: () => void }) {
  const [answer, setAnswer] = useState<CloudAnswer["data"] | null>(null);
  const [failed, setFailed] = useState("");
  const [form, setForm] = useState<"" | "key" | "settings">("");
  // The account the form is for: its id, or null for a new one.
  const [target, setTarget] = useState<string | null>(null);
  const [person, setPerson] = useState("");
  const [account, setAccount] = useState("");
  const [key, setKey] = useState("");
  const [hours, setHours] = useState(HOURS_DEFAULT);
  const [video, setVideo] = useState(true);
  const [sure, setSure] = useState<string | null>(null);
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
    setSure(null);
    onChange();
    return ok;
  }

  const clouds: Cloud[] = answer?.clouds ?? (answer?.cloud ? [answer.cloud] : []);
  const idOf = (cloud: Cloud): string => cloud.id ?? "";
  const of = (cloud: Cloud): Record<string, unknown> => (cloud.id ? { id: cloud.id } : {});

  function open(which: "key" | "settings", cloud: Cloud | null) {
    setTarget(cloud ? idOf(cloud) : null);
    setPerson(cloud ? cloud.person ?? "" : clouds.length === 0 ? "Me" : "");
    setAccount(cloud?.account ?? "");
    setKey("");
    setHours(cloud?.hoursMax ?? HOURS_DEFAULT);
    setVideo(cloud?.video ?? true);
    setNote("");
    setSure(null);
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
    const which = { ...(target ? { id: target } : {}), ...(person.trim() ? { person: person.trim() } : {}), hoursMax: hours, video };
    const ok = form === "key" ? await run("save", { ...which, account: account.trim(), key: key.trim() }) : await run("settings", which);
    if (ok) {
      // The key leaves the page as soon as it is saved.
      setKey("");
      setForm("");
    }
  }

  if (!answer) return failed ? <Panel title="Kaggle graphics"><p className={kit.note} role="status">{failed}</p></Panel> : null;

  // A server older than this screen keeps one account and no names.
  const named = answer.clouds !== undefined;
  const most = named ? answer.most ?? 1 : 1;
  const limit = answer.hoursLimit ?? 30;
  const others = clouds.filter((one) => target === null || idOf(one) !== target);
  const hoursOk = Number.isInteger(hours) && hours >= 1 && hours <= limit;
  const who = person.trim();
  const whoTwice = who !== "" && others.some((one) => (one.person ?? "").toLowerCase() === who.toLowerCase());
  const whoBad = who !== "" && !PERSON.test(who);
  const whoOk = !named || (PERSON.test(who) && !whoTwice);
  const nameTwice = account.trim() !== "" && others.some((one) => one.account.toLowerCase() === account.trim().toLowerCase());
  const nameBad = account.trim() !== "" && !ACCOUNT.test(account.trim());
  const keyBad = key.trim() !== "" && !KEY.test(key.trim());
  const keyOk = ACCOUNT.test(account.trim()) && !nameTwice && KEY.test(key.trim());
  const edited = target === null ? null : clouds.find((one) => idOf(one) === target) ?? null;
  const formTitle = form === "settings" ? `Settings: ${edited?.person || edited?.account || "Kaggle"}` : edited ? `Replace the key: ${edited.person || edited.account}` : clouds.length ? "Add another person's Kaggle account" : "";

  return (
    <Panel title="Kaggle graphics" hint={clouds.length && named ? `${clouds.length} of ${most} accounts` : undefined}>
      {clouds.length === 0 && !form ? (
        <>
          <p className={kit.note}>Kaggle lends a free online graphics card for about 30 hours a week. With your Kaggle key, the app starts one by itself when a video part has waited 5 minutes for a laptop, and stops it 10 minutes after the last work.</p>
          <p className={`${kit.note} ${shared.after}`}>Use your own one Kaggle account. Kaggle is made for data work, so it may limit or close an account that renders video; that risk is on your Kaggle account.</p>
          {answer.canLock === false ? <p className={`${kit.note} ${shared.after}`}>The server cannot lock keys just now, so a key cannot be added.</p> : null}
          <p className={shared.actions}><Button look="primary" onClick={() => open("key", null)} disabled={busy || answer.canLock === false}>Add Kaggle key</Button></p>
        </>
      ) : null}
      {form ? (
        <form onSubmit={(event) => void save(event)} noValidate>
          {formTitle ? <div className={own.lead}><p className={kit.note}><b>{formTitle}</b></p></div> : null}
          {named ? (
            <div className={`${shared.grid} ${own.lead}`}>
              <label className={shared.field}>
                <span className={kit.label}>Whose account</span>
                <input className={kit.input} name="person" value={person} maxLength={30} autoComplete="off" spellCheck={false} placeholder="Father" onChange={(event) => setPerson(event.target.value)} />
                <small data-bad={whoBad || whoTwice}>{whoTwice ? `You already have a Kaggle account for ${who}. Each account must belong to a different person.` : whoBad ? "Only letters, numbers and spaces, up to 30." : "The person this Kaggle account belongs to, such as Me or Father. Each account must belong to a different person, and be used with their agreement."}</small>
              </label>
            </div>
          ) : null}
          {form === "key" ? (
            <div className={shared.grid}>
              <label className={shared.field}>
                <span className={kit.label}>Kaggle user name</span>
                <input className={kit.input} name="account" value={account} maxLength={120} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="asha-videos" onChange={(event) => setAccount(nameFrom(event.target.value))} />
                <small data-bad={nameBad || nameTwice}>{nameTwice ? "That Kaggle account is already added." : nameBad ? "A Kaggle user name has no spaces: only letters, numbers and dashes, 3 or more. It is the last part of the profile address, kaggle.com/your-name." : "The last part of the Kaggle profile address, kaggle.com/your-name."}</small>
              </label>
              <label className={shared.field}>
                <span className={kit.label}>Kaggle key</span>
                <input className={kit.input} name="kaggleKey" type="password" value={key} maxLength={200} autoComplete="new-password" spellCheck={false} onChange={(event) => typeKey(event.target.value)} />
                <small data-bad={keyBad}>{keyBad ? "A Kaggle key has no spaces: 20 or more letters and numbers. Paste it again." : "On Kaggle: the account's picture, Settings, API, Create new token. It is kept locked on the server and never shown again."}</small>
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
            <Button look="primary" type="submit" disabled={busy || !hoursOk || !whoOk || (form === "key" && !keyOk)}>{busy ? "Saving…" : form === "key" ? "Save and check the key" : "Save"}</Button>
            <Button onClick={() => { setKey(""); setForm(""); }} disabled={busy}>Cancel</Button>
          </p>
        </form>
      ) : null}
      {clouds.length && !form ? (
        <>
          {clouds.length > 1 ? <div className={own.lead}><p className={kit.note}>Waiting parts are shared between these accounts: each waiting part starts one more, the least used first.</p></div> : null}
          {clouds.map((cloud) => {
            const running = cloud.state === "starting" || cloud.state === "working";
            const state = STATE[cloud.state];
            const asked = sure === idOf(cloud);
            const row = cloud.person ? `Kaggle · ${cloud.person}` : "Kaggle graphics";
            return (
              <div key={idOf(cloud) || cloud.account} className={own.account} data-account={cloud.account}>
                <div className={own.who}>
                  <div>
                    <b>{cloud.person || cloud.account}</b>
                    <small>{cloud.person ? `${cloud.account} · ` : ""}key ends in {cloud.hint} · added {formatDay(cloud.addedAt.slice(0, 10))}</small>
                  </div>
                  <Chip tone={state.tone}>{state.word}</Chip>
                </div>
                {cloud.state === "problem" && cloud.note ? <p className={kit.note}>{cloud.note} Your laptops go on working as before.</p> : null}
                {cloud.state === "working" ? <p className={kit.note}>{cloud.work ? `${cloud.work.title}: rendering part ${cloud.work.part} of ${cloud.work.parts}.` : "Waiting for a part."} It stops by itself 10 minutes after the last work.</p> : null}
                {cloud.state === "starting" ? <p className={kit.note}>Kaggle is starting. It shows in the laptops above as &quot;{row}&quot; when it is ready, in a few minutes.</p> : null}
                {cloud.state === "ready" && cloud.note ? <p className={kit.note}>{cloud.note}</p> : null}
                <p className={`${kit.note} ${shared.after}`}>{hoursOf(cloud.usedMinutes)} of {cloud.hoursMax} hours used in the last 7 days · {cloud.video ? "starts by itself when a part waits" : "starts only with Test now"}</p>
                <progress className={ticks.bar} value={Math.min(cloud.usedMinutes, cloud.hoursMax * 60)} max={cloud.hoursMax * 60} aria-label={`${cloud.person || cloud.account}: Kaggle hours used, ${hoursOf(cloud.usedMinutes)} of ${cloud.hoursMax} hours`} />
                {cloud.run ? <p className={kit.note}>{runLine(cloud.run)}</p> : <p className={kit.note}>Not used yet. Test now starts Kaggle once, so you can see that it works.</p>}
                <p className={shared.actions}>
                  {asked ? (
                    <>
                      <Button look="danger" onClick={() => void run("remove", of(cloud))} disabled={busy}>Yes, remove the key</Button>
                      <Button look="quiet" onClick={() => setSure(null)} disabled={busy}>Keep it</Button>
                    </>
                  ) : (
                    <>
                      {running ? <Button look="danger" onClick={() => void run("stop", of(cloud))} disabled={busy}>Stop now</Button> : null}
                      {cloud.state === "ready" ? <Button look="primary" onClick={() => void run("test", of(cloud))} disabled={busy}>{busy ? "Starting…" : "Test now"}</Button> : null}
                      {running ? null : <Button onClick={() => open("key", cloud)} disabled={busy}>Replace key</Button>}
                      {running ? null : <Button onClick={() => open("settings", cloud)} disabled={busy}>Settings</Button>}
                      <Button look="quiet" onClick={() => setSure(idOf(cloud))} disabled={busy}>Remove</Button>
                    </>
                  )}
                </p>
                {asked ? <p className={`${kit.note} ${shared.after}`}>The key is deleted from the server and Kaggle is stopped at once. A part it has not finished goes to a laptop.</p> : null}
              </div>
            );
          })}
          {named && clouds.length < most ? (
            <div className={own.more}>
              <p className={kit.note}>A second account must be another person&apos;s own, such as a family member&apos;s, added with their agreement. Kaggle allows one account for each person, and the risk to an account stays with its owner.</p>
              <p className={shared.actions}><Button onClick={() => open("key", null)} disabled={busy || answer.canLock === false}>Add another person&apos;s account</Button></p>
            </div>
          ) : null}
        </>
      ) : null}
      <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
    </Panel>
  );
}
