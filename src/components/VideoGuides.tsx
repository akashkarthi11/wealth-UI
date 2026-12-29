"use client";

import { useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { VideoChannel, VideoChannelsView, VideoGuide, VideoGuideKind, VideoGuidesView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button, { LinkButton } from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import styles from "./VideoAi.module.css";
import { ChannelSwitch, VIDEO_CHANNELS_ROUTE, VideoParts, useChosenChannel } from "./VideoChannelBar";
import shared from "./VideoChannels.module.css";

const BODY_MAX = 60000;
const NOTE_MS = 6000;
const KINDS: { kind: VideoGuideKind; name: string; about: string }[] = [
  { kind: "creator", name: "Creator guide", about: "How a video is made: topic, script, voice, motion, the checks before upload." },
  { kind: "seo", name: "SEO guide", about: "Title, first line, description, tags, hashtags, chapters, thumbnail, captions, playlist." },
  { kind: "viewer_test", name: "Viewer test guide", about: "How the AI plays viewers on a draft, and what it must repair." },
  { kind: "lessons", name: "Lessons", about: "What each finished video taught, with its real numbers." },
  { kind: "restrictions", name: "Restrictions", about: "What to do and what not to do. Read before every video." },
  { kind: "cartoon", name: "Cartoon guide", about: "What to install and how to make the animation. The AI gets it only when Cartoon is on." },
];

// "2026-12-27T21:40" as a day, with the time when asked.
const dayOf = (at: string | null | undefined, time = false): string => (at ? `${formatDay(at.slice(0, 10))}${time && at.length >= 16 ? `, ${at.slice(11, 16)}` : ""}` : "");
const by = (guide: VideoGuide): string => (guide.savedBy ? `by ${guide.savedBy}` : "the starting copy");

function metaLine(guide: VideoGuide | undefined): string {
  if (!guide) return "Not written yet";
  return `Version ${guide.version} · ${guide.savedBy ? `changed ${dayOf(guide.createdAt)} ${by(guide)}` : `${by(guide)}, ${dayOf(guide.createdAt)}`}`;
}

interface EditorProps {
  channel: VideoChannel;
  kind: VideoGuideKind;
  onBack: (changed: boolean) => void;
}

// One guide: its text, saved as a new version each time, and its older versions.
function GuideEditor({ channel, kind, onBack }: EditorProps) {
  const { data, loading, error, reload } = useApi<VideoGuidesView>(ENDPOINTS.videoIdeas.guides, { channelId: channel.id, kind });
  // What a save or a put-back answered: newer than the read above.
  const [after, setAfter] = useState<VideoGuidesView | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [changed, setChanged] = useState(false);
  const about = KINDS.find((one) => one.kind === kind) ?? KINDS[0];

  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(""), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  // Opened again right after a save: never the copy read before it.
  useEffect(() => reload(), [reload]);

  if (loading && !data) return <StateMessage kind="loading" text="Reading the guide…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The guide could not be loaded."} onRetry={reload} />;

  const view = after ?? data;
  const current = view.guides.find((guide) => guide.kind === kind);
  const saved = current?.body ?? "";
  const text = draft ?? saved;
  const next = (current?.version ?? 0) + 1;
  const dirty = text !== saved;
  const ready = dirty && text.trim().length > 0 && text.length <= BODY_MAX;

  async function send(endpoint: string, body: Record<string, unknown>, done: string) {
    setBusy(true);
    setProblem("");
    setNote("");
    const result = await apiPost<VideoGuidesView>(endpoint, { channelId: channel.id, kind, ...body });
    setBusy(false);
    // A note in the answer means it was not done.
    if (result.ok && result.data && !result.data.note) {
      setAfter(result.data);
      setDraft(null);
      setChanged(true);
      setNote(done);
      return;
    }
    setProblem(result.ok ? result.data?.note || "It was not saved. Try again." : result.error || "It was not saved. Try again.");
  }

  return (
    <Stack>
      <PageHead title={about.name} sub={`${channel.title} · ${current ? `version ${current.version}` : "not written yet"}`}>
        <Button onClick={() => onBack(changed)} disabled={busy}>Back</Button>
        <Button look="primary" onClick={() => void send(ENDPOINTS.videoIdeas.saveGuide, { body: text }, `Saved as version ${next}.`)} disabled={busy || !ready}>{busy ? "Saving…" : `Save as version ${next}`}</Button>
      </PageHead>
      <VideoParts on="guides" />
      {problem ? <StateMessage kind="error" text={problem} /> : null}
      <div className={styles.edit}>
        <Panel title="Text" hint="The AI reads it exactly as written">
          <textarea className={`${kit.input} ${styles.text}`} spellCheck={false} aria-label={`${about.name} text`} value={text} maxLength={BODY_MAX} disabled={busy} onChange={(event) => setDraft(event.target.value)} />
          <p className={`${kit.note} ${styles.status}`} role="status">{note || (text.length >= BODY_MAX ? `The guide is full: ${BODY_MAX.toLocaleString("en-IN")} letters at most.` : dirty ? "Changed, not saved yet." : "")}</p>
        </Panel>
        <Panel title="Versions">
          {view.versions.length === 0 ? <p className={kit.note}>No version yet.</p> : (
            <ul className={styles.list}>
              {view.versions.map((version) => (
                <li key={version.id}>
                  <div>
                    <b>Version {version.version}</b>
                    <small>{dayOf(version.createdAt, true)}, {by(version)}</small>
                  </div>
                  {version.current
                    ? <Chip tone="pos">Now</Chip>
                    : <Button small onClick={() => void send(ENDPOINTS.videoIdeas.restoreGuide, { version: version.version }, `Version ${version.version} is put back as version ${next}.`)} disabled={busy}>Put back</Button>}
                </li>
              ))}
            </ul>
          )}
          <p className={`${kit.note} ${shared.after}`}>Saving makes a new version. Older ones are kept.</p>
        </Panel>
      </div>
    </Stack>
  );
}

// The guides of one channel.
function GuideCards({ channel, fresh, onOpen }: { channel: VideoChannel; fresh: boolean; onOpen: (kind: VideoGuideKind) => void }) {
  const { data, loading, error, reload } = useApi<VideoGuidesView>(ENDPOINTS.videoIdeas.guides, { channelId: channel.id });
  // After a save the cards are read again, never taken from the copy read before it.
  useEffect(() => {
    if (fresh) reload();
  }, [fresh, reload]);
  if (loading && !data) return <StateMessage kind="loading" text="Reading the guides…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The guides could not be loaded."} onRetry={reload} />;
  return (
    <>
      {data.note ? <StateMessage kind="error" text={data.note} /> : null}
      <div className={shared.grid}>
        {KINDS.map((one) => {
          const guide = data.guides.find((item) => item.kind === one.kind);
          return (
            <Panel key={one.kind} title={one.name}>
              <div className={styles.card}>
                <p className={kit.note}>{one.about}</p>
                <p className={styles.meta}>{metaLine(guide)}</p>
                <p className={styles.row}><Button onClick={() => onOpen(one.kind)}>{guide ? "Open" : "Write it"}</Button></p>
              </div>
            </Panel>
          );
        })}
      </div>
      <p className={`${kit.note} ${styles.wide}`}>A new channel starts with a copy of these, with empty lessons. Changing one channel&apos;s guide does not change another&apos;s.</p>
    </>
  );
}

// Guides: what every AI reads before it makes a video for the channel.
export default function VideoGuides() {
  const { data, loading, error, reload } = useApi<VideoChannelsView>(ENDPOINTS.videoIdeas.channels);
  const [chosen, choose] = useChosenChannel();
  const [open, setOpen] = useState<VideoGuideKind | "">("");
  const [saved, setSaved] = useState(false);

  if (loading && !data) return <StateMessage kind="loading" text="Reading the channels…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The channels could not be loaded."} onRetry={reload} />;

  const channel = data.channels.find((one) => one.id === chosen) ?? data.channels[0];
  if (channel && open) {
    return <GuideEditor key={`${channel.id}-${open}`} channel={channel} kind={open} onBack={(changed) => { setOpen(""); if (changed) setSaved(true); }} />;
  }

  return (
    <Stack>
      <PageHead title="Guides" sub="What every AI reads before it makes a video for the channel." />
      <VideoParts on="guides" />
      {channel ? (
        <>
          <ChannelSwitch channels={data.channels} value={channel.id} onChange={choose} />
          <GuideCards key={channel.id} channel={channel} fresh={saved} onOpen={setOpen} />
        </>
      ) : (
        <Panel title="No channel yet">
          <div className={shared.empty}>
            <p className={kit.note}>Guides belong to a channel. Add your YouTube channel first.</p>
            <LinkButton href={VIDEO_CHANNELS_ROUTE} look="primary">Add channel</LinkButton>
          </div>
        </Panel>
      )}
    </Stack>
  );
}
