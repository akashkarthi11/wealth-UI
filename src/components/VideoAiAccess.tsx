"use client";

import { type FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { AiKey, AiKeyCall, AiKeysView, VideoChannel, VideoChannelsView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import styles from "./VideoAi.module.css";
import { VideoParts } from "./VideoChannelBar";
import shared from "./VideoChannels.module.css";
import { weekday } from "./VideoPlan";

const NAME_MAX = 40;
const COPIED_MS = 2500;
const AI_START_PATH = "/api/ai/v1/start";
const AI_MCP_PATH = "/api/ai/mcp";

// The lines the owner hands to an AI: the address of the first call, the MCP address for tools that connect to MCP servers, and the key.
const linesFor = (key: string): string => `Address: ${window.location.origin}${AI_START_PATH}
MCP address: ${window.location.origin}${AI_MCP_PATH}
Key: ${key}`;
const INDIA_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const CAN = [
  "Read the channel, its guides, approved ideas and numbers",
  "Take an approved idea, so no other AI makes the same one",
  "Have the title, description and tags checked",
  "Upload one video for that idea: Private, with its public time",
  "Add a lesson after the video",
];
const CANNOT = ["Approve or reject ideas", "Make a video public at once", "Change or delete a video that is uploaded", "See or change anything else in Wealth"];
// What a call is named on the screen; a call not listed here shows its own name in plain letters.
const CALL_TEXT: Record<string, string> = {
  start: "Read the start page",
  channels: "Read the channels",
  channel: "Read the channel",
  guides: "Read the guides",
  guide: "Read a guide",
  ideas: "Read approved ideas",
  report: "Read the numbers",
  lesson: "Added a lesson",
  "lesson-add": "Added a lesson",
  "add-lesson": "Added a lesson",
  claim: "Took the idea",
  release: "Gave the idea back",
  "seo-check": "Text check",
  "open-upload": "Upload opened",
  finish: "Upload finished",
  "after-public": "After the video was public",
  "blog-posts": "Read the blog posts",
  "blog-save": "Saved a blog post",
  "blog-remove": "Removed a blog post",
};

const today = (): string => INDIA_DAY.format(new Date());
const callText = (call: string): string => CALL_TEXT[call] ?? `${call.charAt(0).toUpperCase()}${call.slice(1).replace(/[-_]/g, " ")}`;
const isUpload = (call: AiKeyCall): boolean => call.call.includes("upload") || call.call === "finish";

// "2026-12-27T14:02" as "today 14:02" or a day and a time.
function when(at: string | null | undefined): string {
  if (!at) return "";
  const day = at.slice(0, 10);
  const time = at.slice(11, 16);
  return day === today() ? `today ${time}` : `${formatDay(day)}${time ? `, ${time}` : ""}`;
}

const channelLine = (key: AiKey): string => (key.channelIds.length === 0 ? "Every channel" : key.channelNames.join(", ") || "No channel");

function usedLine(key: AiKey): string {
  if (key.cut) return `Cut on ${formatDay(key.revokedAt?.slice(0, 10))}`.trim();
  const parts = [`Made ${formatDay(key.createdAt?.slice(0, 10))}`, key.lastUsedAt ? `last used ${when(key.lastUsedAt)}` : "never used"];
  if (key.callsToday > 0) parts.push(`${key.callsToday} ${key.callsToday === 1 ? "call" : "calls"} today`);
  return parts.join(" · ");
}

// The clipboard, with the older way for a browser or a page that does not allow it.
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const done = document.execCommand("copy");
      area.remove();
      return done;
    } catch {
      return false;
    }
  }
}

function KeyRow({ aiKey, busy, onCalls, onCut, onRemove }: { aiKey: AiKey; busy: boolean; onCalls: () => void; onCut: () => void; onRemove: () => void }) {
  const [sure, setSure] = useState<"" | "cut" | "remove">("");
  return (
    <li data-cut={aiKey.cut}>
      <div>
        <b>{aiKey.name}</b>
        <small>{channelLine(aiKey)}{aiKey.hint ? ` · ends in ${aiKey.hint}` : ""}</small>
        <small>{usedLine(aiKey)}</small>
      </div>
      <span className={styles.row}>
        {aiKey.cut ? <Chip>Cut</Chip> : null}
        {sure ? (
          <>
            <Button small look="danger" onClick={() => { const chosen = sure; setSure(""); (chosen === "cut" ? onCut : onRemove)(); }} disabled={busy}>{sure === "cut" ? "Yes, cut it" : "Yes, remove it"}</Button>
            <Button small look="quiet" onClick={() => setSure("")} disabled={busy}>Keep it</Button>
          </>
        ) : (
          <>
            {aiKey.cut ? null : <Button small onClick={onCalls} disabled={busy}>What it did</Button>}
            {aiKey.cut ? null : <Button small look="danger" onClick={() => setSure("cut")} disabled={busy}>Cut key</Button>}
            <Button small look="quiet" onClick={() => setSure("remove")} disabled={busy}>Remove</Button>
          </>
        )}
      </span>
      {sure === "cut" ? <p className={kit.note}>The AI that uses this key is refused from now on. A cut key cannot be turned on again.</p> : null}
      {sure === "remove" ? <p className={kit.note}>{aiKey.cut ? "" : "The AI that uses this key is refused from now on. "}The key and the record of what it did are deleted for good.</p> : null}
    </li>
  );
}

// A new key in three steps. The key is held here only, and is gone when this part closes.
function NewKey({ channels, onDone }: { channels: VideoChannel[]; onDone: (made: boolean) => void }) {
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<string[]>(() => channels.map((channel) => channel.id));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [made, setMade] = useState<{ key: string; name: string; channels: string } | null>(null);
  const [copied, setCopied] = useState("");
  const ready = name.trim().length > 0 && chosen.length > 0;

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(""), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function make(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !ready || made) return;
    setBusy(true);
    setProblem("");
    const result = await apiPost<AiKeysView>(ENDPOINTS.videoIdeas.createAiKey, { name: name.trim(), channelIds: chosen });
    setBusy(false);
    if (result.ok && result.data?.newKey) {
      setMade({ key: result.data.newKey, name: name.trim(), channels: channels.filter((channel) => chosen.includes(channel.id)).map((channel) => channel.title).join(", ") });
      return;
    }
    setProblem(result.ok ? result.data?.note || "The key was not made. Try again." : result.error || "The key was not made. Try again.");
  }

  async function copy(what: "key" | "both") {
    if (!made) return;
    const text = what === "key" ? made.key : linesFor(made.key);
    setCopied((await copyText(text)) ? (what === "key" ? "The key is copied." : "The three lines are copied.") : "Copying is not allowed here. Select the text and copy it by hand.");
  }

  return (
    <Stack>
      <PageHead title="New key" sub="One key for each AI tool, so you can cut one and keep the others.">
        <Button onClick={() => onDone(Boolean(made))} disabled={busy}>Back</Button>
      </PageHead>
      <VideoParts on="ai-access" />
      {problem ? <StateMessage kind="error" text={problem} /> : null}

      <Panel title="1. Name it and choose the channels">
        {made ? (
          <dl className={shared.facts}>
            <div><dt>Name</dt><dd>{made.name}</dd></div>
            <div><dt>Channels it may use</dt><dd>{made.channels}</dd></div>
          </dl>
        ) : (
          <form onSubmit={(event) => void make(event)} noValidate>
            <div className={shared.form}>
              <label className={shared.field}>
                <span className={kit.label}>Name</span>
                <input className={kit.input} value={name} maxLength={NAME_MAX} autoFocus placeholder="OpenAI agent" onChange={(event) => setName(event.target.value)} />
                <small>Which AI will use it.</small>
              </label>
              <div className={shared.field}>
                <span className={kit.label}>Channels it may use</span>
                <span className={kit.pills} role="group" aria-label="Channels it may use">
                  {channels.map((channel) => {
                    const on = chosen.includes(channel.id);
                    return <button key={channel.id} type="button" className={kit.pill} aria-pressed={on} onClick={() => setChosen((now) => (now.includes(channel.id) ? now.filter((id) => id !== channel.id) : [...now, channel.id]))}>{channel.title}{channel.active ? "" : " (paused)"}</button>;
                  })}
                </span>
                {chosen.length === 0 ? <small data-bad="true">Pick at least one channel.</small> : null}
              </div>
            </div>
            <p className={shared.actions}>
              <Button look="primary" type="submit" disabled={busy || !ready}>{busy ? "Making the key…" : "Make the key"}</Button>
            </p>
          </form>
        )}
      </Panel>

      {made ? (
        <>
          <Panel title="2. Copy it now" aside={<Chip tone="warn">Shown once</Chip>}>
            <p className={styles.key}>
              <code>{made.key}</code>
              <Button small onClick={() => void copy("key")}>Copy</Button>
            </p>
            <p className={`${kit.note} ${shared.after} ${styles.wide}`}>This is the only time the key is shown. The app keeps a fingerprint of it, not the key. If it is lost, cut it and make a new one.</p>
          </Panel>
          <Panel title="3. Give the AI these lines">
            <pre className={styles.pre}>{linesFor(made.key)}</pre>
            <p className={`${kit.note} ${shared.after} ${styles.wide}`}>The address tells the AI what to do next: read the channel, the guides and the approved ideas, make the video, have the text checked, upload.</p>
            <p className={`${kit.note} ${shared.after} ${styles.wide}`}>For an AI tool that connects to MCP servers, give it the MCP address and the same key as the Authorization header: Bearer, a space, then the key.</p>
            <p className={shared.actions}>
              <Button onClick={() => void copy("both")}>Copy the three lines</Button>
              <Button look="primary" onClick={() => onDone(true)}>I have copied it</Button>
            </p>
            <p className={`${kit.note} ${styles.status}`} role="status">{copied}</p>
          </Panel>
        </>
      ) : null}
    </Stack>
  );
}

type Show = "all" | "refused" | "uploads";

// Every call the keys made, newest first, one card per day.
function Activity({ keys, first, onBack }: { keys: AiKey[]; first: string; onBack: () => void }) {
  const [keyId, setKeyId] = useState(first);
  const [show, setShow] = useState<Show>("all");
  const { data, loading, error, reload } = useApi<AiKeysView>(ENDPOINTS.videoIdeas.aiKeyCalls, keyId ? { id: keyId } : undefined);
  const calls = data?.calls ?? [];
  const refused = calls.filter((call) => !call.ok).length;
  const shown = calls.filter((call) => (show === "refused" ? !call.ok : show === "uploads" ? isUpload(call) : true));
  const days = [...new Set(shown.map((call) => call.calledAt.slice(0, 10)))];
  const now = today();

  return (
    <Stack>
      <PageHead title="What the AI did" sub="Every call a key makes is kept here.">
        <Button onClick={onBack}>Back to keys</Button>
      </PageHead>
      <VideoParts on="ai-access" />
      {keys.length > 1 ? (
        <div className={shared.switch}>
          <span className={kit.label}>Key</span>
          <span className={kit.pills} role="group" aria-label="Key">
            <button type="button" className={kit.pill} aria-pressed={keyId === ""} onClick={() => setKeyId("")}>All keys</button>
            {keys.map((one) => <button key={one.id} type="button" className={kit.pill} aria-pressed={one.id === keyId} onClick={() => setKeyId(one.id)}>{one.name}</button>)}
          </span>
        </div>
      ) : null}
      <div className={shared.switch}>
        <span className={kit.label}>Show</span>
        <span className={kit.pills} role="group" aria-label="Show">
          <button type="button" className={kit.pill} aria-pressed={show === "all"} onClick={() => setShow("all")}>All</button>
          <button type="button" className={kit.pill} aria-pressed={show === "refused"} onClick={() => setShow("refused")}>Refused{refused ? <span className={kit.pillCount}> {refused}</span> : null}</button>
          <button type="button" className={kit.pill} aria-pressed={show === "uploads"} onClick={() => setShow("uploads")}>Uploads</button>
        </span>
      </div>
      {loading && !data ? <StateMessage kind="loading" text="Reading the calls…" /> : null}
      {error && !data ? <StateMessage kind="error" text={error} onRetry={reload} /> : null}
      {data && shown.length === 0 ? <StateMessage kind="empty" text={calls.length === 0 ? "No call has been made yet." : show === "refused" ? "No call was refused." : "No upload yet."} /> : null}
      {days.map((day) => {
        const rows = shown.filter((call) => call.calledAt.slice(0, 10) === day);
        return (
          <Panel key={day} title={`${day === now ? "Today, " : ""}${weekday(day)} ${formatDay(day)}`} hint={`${rows.length} ${rows.length === 1 ? "call" : "calls"}`}>
            <ul className={styles.log}>
              {rows.map((call) => (
                <li key={call.id} data-ok={call.ok}>
                  <time>{call.calledAt.slice(11, 16)}</time>
                  <div>
                    <b>{callText(call.call)}</b>
                    <small>{[call.keyName, call.channelName].filter(Boolean).join(" · ")}</small>
                  </div>
                  <span>{call.ok ? call.note || "Done" : `Refused: ${call.note || "no reason given"}`}</span>
                </li>
              ))}
            </ul>
          </Panel>
        );
      })}
      {data && calls.length > 0 ? <p className={kit.note}>The newest {calls.length} {calls.length === 1 ? "call is" : "calls are"} shown.</p> : null}
    </Stack>
  );
}

// AI access: the named keys an AI tool uses for the video part, and what each one did.
export default function VideoAiAccess() {
  const { data, loading, error, reload } = useApi<AiKeysView>(ENDPOINTS.videoIdeas.aiKeys);
  const channels = useApi<VideoChannelsView>(ENDPOINTS.videoIdeas.channels);
  // "" = the keys, "new" = a new key, "calls" = what the AI did.
  const [view, setView] = useState<"" | "new" | "calls">("");
  const [callsOf, setCallsOf] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function cut(key: AiKey) {
    setBusy(true);
    setNote("");
    const result = await apiPost<AiKeysView>(ENDPOINTS.videoIdeas.cutAiKey, { id: key.id });
    setBusy(false);
    setNote(result.ok ? result.data?.note || `Cut: ${key.name}` : result.error || "The key was not cut. Try again.");
    if (result.ok) reload();
  }

  async function remove(key: AiKey) {
    setBusy(true);
    setNote("");
    const result = await apiPost<AiKeysView>(ENDPOINTS.videoIdeas.removeAiKey, { id: key.id });
    setBusy(false);
    setNote(result.ok ? result.data?.note || `Removed: ${key.name}` : result.error || "The key was not removed. Try again.");
    if (result.ok) reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Reading the keys…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The keys could not be loaded."} onRetry={reload} />;

  const channelList = channels.data?.channels ?? [];
  if (view === "new") {
    return <NewKey channels={channelList} onDone={(made) => { setView(""); if (made) reload(); }} />;
  }
  if (view === "calls") {
    return <Activity keys={data.keys} first={callsOf} onBack={() => setView("")} />;
  }

  const inUse = data.keys.filter((key) => !key.cut).length;
  const noChannel = !channels.loading && channelList.length === 0;
  return (
    <Stack>
      <PageHead title="AI access" sub="A key lets an AI make and upload videos for the channels you choose. It reaches the video part only, never banks, investments or other money data.">
        <Button look="primary" onClick={() => { setNote(""); setView("new"); }} disabled={busy || channelList.length === 0}>New key</Button>
      </PageHead>
      <VideoParts on="ai-access" />
      <Panel title="Keys" hint={data.keys.length ? `${inUse} in use` : undefined}>
        {data.keys.length === 0 ? (
          <p className={kit.note}>{noChannel ? "Add a channel first, on Channels. A key works for the channels you choose." : "No key yet. Make one for each AI tool that will make videos."}</p>
        ) : (
          <ul className={styles.list}>
            {data.keys.map((key) => (
              <KeyRow key={key.id} aiKey={key} busy={busy} onCalls={() => { setCallsOf(key.id); setView("calls"); }} onCut={() => void cut(key)} onRemove={() => void remove(key)} />
            ))}
          </ul>
        )}
        <p className={`${kit.note} ${styles.status}`} role="status">{note}</p>
      </Panel>
      <div className={shared.grid}>
        <Panel title="A key can">
          <ul className={styles.ticks}>{CAN.map((line) => <li key={line}>{line}</li>)}</ul>
        </Panel>
        <Panel title="A key cannot">
          <ul className={styles.ticks} data-no="true">{CANNOT.map((line) => <li key={line}>{line}</li>)}</ul>
        </Panel>
      </div>
    </Stack>
  );
}
