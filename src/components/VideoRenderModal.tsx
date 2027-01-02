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
const MONEY_DEFAULT = 25;
const MONEY_CHOICES = [5, 10, 15, 20, 25];
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9-]{2,49}$/;
const KEY = /^[A-Za-z0-9_-]{20,200}$/;

interface ModalRun { startedAt: string; endedAt: string; why: string; card: string; endedAs: string }
interface ModalCloud {
  id: string; account: string; hint: string; addedAt: string; moneyMax: number; usedCents: number; monthMinutes: number; video: boolean;
  state: "ready" | "starting" | "working" | "problem"; note: string; work: { title: string; part: number; parts: number } | null; run: ModalRun | null;
}
// modal is missing while the server is older than this screen.
interface ModalAnswer { ok: boolean; note?: string | null; data?: { canLock?: boolean; moneyLimit?: number; modal?: ModalCloud[] } }

const STATE: Record<ModalCloud["state"], { word: string; tone?: ChipTone }> = {
  ready: { word: "Ready" },
  starting: { word: "Starting", tone: "warn" },
  working: { word: "Working", tone: "pos" },
  problem: { word: "Needs you", tone: "neg" },
};

const when = (at: string): string => (at ? `${formatDay(at.slice(0, 10))}, ${at.slice(11, 16)}` : "");
const dollars = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
const hoursOf = (minutes: number): string => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

function runLine(run: ModalRun): string {
  const why = run.why === "test" ? "your test" : "a waiting part";
  if (!run.endedAt) return `Started ${when(run.startedAt)} for ${why}.`;
  const how = run.endedAs === "done" ? "stopped by itself" : run.endedAs;
  return `Last run: ${when(run.startedAt)} to ${run.endedAt.slice(11, 16)}, for ${why}${run.card ? ` · ${run.card}` : ""}${how ? ` · ${how}` : ""}`;
}

// Modal graphics: one Modal account whose render worker the app starts when a video part waits and no laptop or Kaggle account took it.
export default function VideoRenderModal({ onChange }: { onChange: () => void }) {
  const [answer, setAnswer] = useState<ModalAnswer["data"] | null>(null);
  const [failed, setFailed] = useState("");
  const [form, setForm] = useState<"" | "key" | "settings">("");
  const [account, setAccount] = useState("");
  const [key, setKey] = useState("");
  const [money, setMoney] = useState(MONEY_DEFAULT);
  const [video, setVideo] = useState(true);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}): Promise<boolean> => {
    const result = await apiPost<ModalAnswer>(ENDPOINTS.videoIdeas.renderCloud, { call: name, data });
    if (!result.ok || !result.data?.data) {
      if (name === "view") setFailed(result.error || "Modal graphics could not be loaded.");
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

  // Nothing is shown while the server does not know Modal yet.
  if (!answer) return failed ? <Panel title="Modal graphics"><p className={kit.note} role="status">{failed}</p></Panel> : null;
  if (answer.modal === undefined) return null;

  const cloud: ModalCloud | null = answer.modal[0] ?? null;
  const limit = answer.moneyLimit ?? MONEY_DEFAULT;
  const choices = MONEY_CHOICES.filter((one) => one <= limit);

  function open(which: "key" | "settings") {
    setAccount(cloud?.account ?? "");
    setKey("");
    setMoney(cloud?.moneyMax ?? MONEY_DEFAULT);
    setVideo(cloud?.video ?? true);
    setNote("");
    setSure(false);
    setForm(which);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const which = { ...(cloud ? { id: cloud.id } : {}), moneyMax: money, video };
    const ok = form === "key" ? await run("modal-save", { ...which, account: account.trim(), key: key.trim() }) : await run("settings", which);
    if (ok) {
      // The key leaves the page as soon as it is saved.
      setKey("");
      setForm("");
    }
  }

  const nameBad = account.trim() !== "" && !ACCOUNT.test(account.trim());
  const keyBad = key.trim() !== "" && !KEY.test(key.trim());
  const keyOk = ACCOUNT.test(account.trim()) && KEY.test(key.trim());
  const running = cloud?.state === "starting" || cloud?.state === "working";
  const of = cloud ? { id: cloud.id } : {};
  const spent = cloud ? Math.min(cloud.usedCents, cloud.moneyMax * 100) : 0;
  const used = cloud ? cloud.usedCents >= cloud.moneyMax * 100 : false;

  return (
    <Panel title="Modal graphics">
      {!cloud && !form ? (
        <>
          <p className={kit.note}>Modal gives $30 of free credit each month for online graphics cards. With your worker key, the app starts one by itself when a video part waits and no laptop or Kaggle account took it, and stops it 10 minutes after the last work.</p>
          <p className={`${kit.note} ${shared.after}`}>It never goes past the money limit you set here, at most ${limit} a month. Use your own one Modal account.</p>
          {answer.canLock === false ? <p className={`${kit.note} ${shared.after}`}>The server cannot lock keys just now, so a key cannot be added.</p> : null}
          <p className={shared.actions}><Button look="primary" onClick={() => open("key")} disabled={busy || answer.canLock === false}>Add Modal key</Button></p>
        </>
      ) : null}
      {form ? (
        <form onSubmit={(event) => void save(event)} noValidate>
          {form === "key" ? (
            <div className={shared.grid}>
              <label className={shared.field}>
                <span className={kit.label}>Modal workspace name</span>
                <input className={kit.input} name="account" value={account} maxLength={50} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="asha-videos" onChange={(event) => setAccount(event.target.value.trim())} />
                <small data-bad={nameBad}>{nameBad ? "A workspace name has no spaces: only letters, numbers and dashes, 3 or more." : "The name of your Modal workspace, as Modal shows it at the top of its pages."}</small>
              </label>
              <label className={shared.field}>
                <span className={kit.label}>Worker key</span>
                <input className={kit.input} name="modalKey" type="password" value={key} maxLength={200} autoComplete="new-password" spellCheck={false} onChange={(event) => setKey(event.target.value)} />
                <small data-bad={keyBad}>{keyBad ? "A worker key has no spaces: 20 or more letters and numbers. Paste it again." : "Made when the render worker was put on your Modal account. It can only start that worker. It is kept locked on the server and never shown again."}</small>
              </label>
            </div>
          ) : null}
          <div className={`${shared.grid} ${form === "key" ? shared.after : ""}`}>
            <label className={shared.field}>
              <span className={kit.label}>Most money a month</span>
              <select className={kit.input} name="moneyMax" value={money} onChange={(event) => setMoney(Number(event.target.value))}>
                {choices.map((one) => <option key={one} value={one}>${one}</option>)}
              </select>
              <small>Modal stops when this much is used in a calendar month. Never more than ${limit}, so the free $30 is not passed.</small>
            </label>
            <p className={kit.note}>
              <label className={ticks.tick}><input type="checkbox" checked={video} disabled={busy} onChange={(event) => setVideo(event.target.checked)} /> Video render: start by itself when a part waits</label>
            </p>
          </div>
          <p className={shared.actions}>
            <Button look="primary" type="submit" disabled={busy || (form === "key" && !keyOk)}>{busy ? "Saving…" : form === "key" ? "Save and check the key" : "Save"}</Button>
            <Button onClick={() => { setKey(""); setForm(""); }} disabled={busy}>Cancel</Button>
          </p>
        </form>
      ) : null}
      {cloud && !form ? (
        <div className={own.account} data-account={cloud.account}>
          <div className={own.who}>
            <div>
              <b>{cloud.account}</b>
              <small>key ends in {cloud.hint} · added {formatDay(cloud.addedAt.slice(0, 10))}</small>
            </div>
            <Chip tone={used && !running ? "neg" : STATE[cloud.state].tone}>{used && !running ? "Limit reached" : STATE[cloud.state].word}</Chip>
          </div>
          {cloud.state === "problem" && cloud.note ? <p className={kit.note}>{cloud.note} Your laptops go on working as before.</p> : null}
          {cloud.state === "working" ? <p className={kit.note}>{cloud.work ? `${cloud.work.title}: rendering part ${cloud.work.part} of ${cloud.work.parts}.` : "Waiting for a part."} It stops by itself 10 minutes after the last work.</p> : null}
          {cloud.state === "starting" ? <p className={kit.note}>Modal is starting. It shows in the laptops above as &quot;Modal&quot; when it is ready, in a few minutes.</p> : null}
          {cloud.state === "ready" && cloud.note ? <p className={kit.note}>{cloud.note}</p> : null}
          {used && !running ? <p className={kit.note}>This month&apos;s ${cloud.moneyMax} is used. Modal starts again on the 1st. Your laptops and Kaggle go on working as before.</p> : null}
          <p className={`${kit.note} ${shared.after}`}>About {dollars(cloud.usedCents)} of ${cloud.moneyMax} used this month ({hoursOf(cloud.monthMinutes)}) · {cloud.video ? "starts by itself when a part waits" : "starts only with Test now"}</p>
          <progress className={ticks.bar} value={spent} max={cloud.moneyMax * 100} aria-label={`Modal money used this month, ${dollars(cloud.usedCents)} of $${cloud.moneyMax}`} />
          {cloud.run ? <p className={kit.note}>{runLine(cloud.run)}</p> : <p className={kit.note}>Not used yet. Test now starts Modal once, so you can see that it works.</p>}
          <p className={shared.actions}>
            {sure ? (
              <>
                <Button look="danger" onClick={() => void run("remove", of)} disabled={busy}>Yes, remove the key</Button>
                <Button look="quiet" onClick={() => setSure(false)} disabled={busy}>Keep it</Button>
              </>
            ) : (
              <>
                {running ? <Button look="danger" onClick={() => void run("stop", of)} disabled={busy}>Stop now</Button> : null}
                {cloud.state === "ready" && !used ? <Button look="primary" onClick={() => void run("test", of)} disabled={busy}>{busy ? "Starting…" : "Test now"}</Button> : null}
                {running ? null : <Button onClick={() => open("key")} disabled={busy}>Replace key</Button>}
                {running ? null : <Button onClick={() => open("settings")} disabled={busy}>Settings</Button>}
                <Button look="quiet" onClick={() => setSure(true)} disabled={busy}>Remove</Button>
              </>
            )}
          </p>
          {sure ? <p className={`${kit.note} ${shared.after}`}>The key is deleted from the server and Modal is stopped at once. A part it has not finished goes to a laptop.</p> : null}
        </div>
      ) : null}
      <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
    </Panel>
  );
}
