"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, GMAIL_CALLBACK_PATH, GOOGLE_SIGNIN_ROOT, ROUTES } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { VideoChannel, VideoChannelConnect, VideoChannelsView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button from "./Button";
import Chip from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import { COUNTRY_TEXT, CountryPills, LANGUAGE_TEXT, VideoParts, countriesOf, dayAndTime, dayWords, useChosenChannel } from "./VideoChannelBar";
import { BlogPanel, BlogSteps, SeoRules, blogLine, seoLine, type BlogPage } from "./VideoChannelBlog";
import { ChannelAiVideo } from "./VideoMaking";
import styles from "./VideoChannels.module.css";
import { weekday } from "./VideoPlan";

const NOTE_MS = 6000;
const TITLE_MAX = 80;
const TEXT_MAX = 200;
const WORDS_MAX = 24;
const WORD = /^[a-z0-9 ]{2,60}$/;
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const YOUTUBE_CHANNEL = "https://www.youtube.com/channel/";
const NEW_CHANNEL: VideoChannel = {
  id: "", title: "", youtubeChannelId: null, topic: "", descriptionLine: "", cartoon: false, longTime: "17:00", shortTime: "18:00", active: true,
  languages: ["en"], searchWords: [], countries: ["IN"], longDays: [2, 5], shortDays: [3, 6],
};

const languageLine = (languages: string[]): string => {
  const [sound, ...rest] = languages.map((code) => LANGUAGE_TEXT[code] ?? code);
  if (!sound) return "";
  return rest.length ? `${sound} sound, ${rest.join(" and ")} captions` : `${sound} sound`;
};

const RIGHT_TEXT: Record<string, string> = {
  upload: "upload videos",
  manage: "change videos (captions, thumbnail, playlists, comments)",
  numbers: "read the channel's numbers",
};

const rightsLine = (rights: string[] | undefined): string => {
  const line = (rights ?? []).map((one) => RIGHT_TEXT[one]).filter(Boolean).join(", ");
  return line ? line.charAt(0).toUpperCase() + line.slice(1) : "Nothing";
};

function SigninChip({ channel }: { channel: VideoChannel }) {
  if (channel.youtubeSignin === "ok") return <Chip tone="pos">Connected</Chip>;
  if (channel.youtubeSignin === "ended") return <Chip tone="warn">Sign-in ended</Chip>;
  return null;
}

const nextVideo = (channel: VideoChannel): string =>
  channel.nextVideoOn ? `${weekday(channel.nextVideoOn)}, ${formatDay(channel.nextVideoOn)}${channel.nextVideoAt ? ` at ${channel.nextVideoAt}` : ""}` : "None planned";

function ChannelCard({ channel, onIdeas, onSettings }: { channel: VideoChannel; onIdeas: () => void; onSettings: () => void }) {
  return (
    <Panel title={channel.title} aside={channel.active && !channel.youtubeSignin ? undefined : <span className={styles.chips}>{channel.active ? null : <Chip tone="warn">Paused</Chip>}<SigninChip channel={channel} /></span>}>
      {channel.youtubeSignin === "ended" ? <p className={styles.warn}>Google no longer accepts the sign-in the app keeps for this channel. Ideas are still gathered.</p> : null}
      <dl className={styles.facts}>
        <div><dt>Language</dt><dd>{languageLine(channel.languages)}</dd></div>
        <div><dt>Focus country</dt><dd>{countriesOf(channel).map((code) => COUNTRY_TEXT[code] ?? code).join(", ")}</dd></div>
        <div><dt>Long videos</dt><dd>{dayWords(channel.longDays, true)} at {channel.longTime}</dd></div>
        <div><dt>Shorts</dt><dd>{dayWords(channel.shortDays, true)} at {channel.shortTime}</dd></div>
        <div><dt>Ideas to decide</dt><dd>{channel.ideasToDecide ?? 0}</dd></div>
        <div><dt>Cartoon</dt><dd>{channel.cartoon ? "On" : "Off"}</dd></div>
        <div><dt>Blog</dt><dd>{blogLine(channel)}</dd></div>
        {seoLine(channel) ? <div><dt>Blog SEO</dt><dd>{seoLine(channel)}</dd></div> : null}
        <div><dt>Next video</dt><dd>{nextVideo(channel)}</dd></div>
        <div><dt>On YouTube</dt><dd>{channel.youtubeChannelId ? <a href={`${YOUTUBE_CHANNEL}${channel.youtubeChannelId}`} target="_blank" rel="noopener noreferrer">Open the channel</a> : "Not linked yet"}</dd></div>
      </dl>
      <p className={styles.actions}>
        <Button onClick={onIdeas}>Ideas</Button>
        <Button onClick={onSettings}>Settings</Button>
      </p>
    </Panel>
  );
}

function DayPills({ label, value, onChange }: { label: string; value: number[]; onChange: (days: number[]) => void }) {
  return (
    <span className={`${kit.pills} ${styles.days}`} role="group" aria-label={label}>
      {DAY_NAMES.map((name, index) => {
        const day = index + 1;
        const on = value.includes(day);
        return <button key={name} type="button" className={kit.pill} aria-pressed={on} onClick={() => onChange(on ? value.filter((one) => one !== day) : [...value, day].sort((a, b) => a - b))}>{name}</button>;
      })}
    </span>
  );
}

type SigninAct = "check" | "forget" | "connect";
// What the server said about a removal: the text to show, and whether it went through.
type RemoveAnswer = { ok: boolean; text: string };

interface FormProps {
  channel: VideoChannel;
  busy: boolean;
  problem: string;
  signinNote: string;
  onSave: (channel: VideoChannel) => void;
  onSignin: (what: SigninAct) => void;
  onRemove: (title: string | null) => Promise<RemoveAnswer>;
  // The blog panel saves by itself: the list is read again, and its pages of steps and rules open over the settings.
  onBlogChanged: () => void;
  onBlogSteps: (page: BlogPage) => void;
  onCancel: () => void;
}

// The YouTube sign-in the app keeps for the channel: connecting with Google, its state, a check now, and forgetting it.
function SigninPanel({ channel, busy, note, onSignin }: { channel: VideoChannel; busy: boolean; note: string; onSignin: (what: SigninAct) => void }) {
  const [sure, setSure] = useState(false);
  if (!channel.youtubeSignin) {
    return (
      <Panel title="YouTube">
        <p className={kit.note}>The app keeps no YouTube sign-in for this channel, so nothing can be uploaded to it. Connect it with Google: you sign in with the Google account of this channel and allow the app to upload videos, change them and read the channel&apos;s numbers.</p>
        <p className={styles.actions}>
          <Button look="primary" onClick={() => onSignin("connect")} disabled={busy}>{busy ? "Opening Google…" : "Connect with Google"}</Button>
        </p>
        <p className={`${kit.note} ${styles.after}`}>You go to Google and come back to the app. Changes on this page that are not saved yet are lost, so save them first. If Google says &quot;Access blocked&quot;, the Google account you chose is not a test user of the Google project this app signs in with: add it there under Audience, then try again.</p>
        {note ? <p className={`${kit.note} ${styles.after}`} role="status">{note}</p> : null}
      </Panel>
    );
  }
  const ended = channel.youtubeSignin === "ended";
  return (
    <Panel title="YouTube" aside={<SigninChip channel={channel} />}>
      {ended ? <p className={styles.warn}>Google no longer accepts this sign-in, or this server can no longer read it. The channel has to be connected again.</p> : null}
      <dl className={styles.facts}>
        <div><dt>Kept since</dt><dd>{dayAndTime(channel.youtubeSigninAt)}</dd></div>
        <div><dt>Last checked</dt><dd>{dayAndTime(channel.youtubeCheckedAt) || "Not yet"}</dd></div>
        <div><dt>It allows the app to</dt><dd>{rightsLine(channel.youtubeRights)}</dd></div>
      </dl>
      <p className={`${kit.note} ${styles.after}`}>The sign-in is kept encrypted on the server and is never shown or given to an AI key. The app uses it to open an upload for an AI key, and asks Google once a day whether it still works.</p>
      <p className={styles.actions}>
        {ended ? <Button look="primary" onClick={() => { setSure(false); onSignin("connect"); }} disabled={busy}>Connect again</Button> : null}
        <Button onClick={() => { setSure(false); onSignin("check"); }} disabled={busy}>{busy ? "Asking Google…" : "Check now"}</Button>
        {sure
          ? <><Button look="danger" onClick={() => { setSure(false); onSignin("forget"); }} disabled={busy}>Yes, forget it</Button><Button look="quiet" onClick={() => setSure(false)} disabled={busy}>Keep it</Button></>
          : <Button look="danger" onClick={() => setSure(true)} disabled={busy}>Forget sign-in</Button>}
      </p>
      {sure ? <p className={`${kit.note} ${styles.after}`}>The app deletes its copy. Google keeps listing the permission until it is removed in the Google account.</p> : null}
      {note ? <p className={`${kit.note} ${styles.after}`} role="status">{note}</p> : null}
    </Panel>
  );
}

// Removing takes two steps: the server says what would go, then the channel's own name typed back removes it.
function RemovePanel({ channel, busy, onRemove }: { channel: VideoChannel; busy: boolean; onRemove: (title: string | null) => Promise<RemoveAnswer> }) {
  const [what, setWhat] = useState("");
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [working, setWorking] = useState(false);
  const matches = typed.trim() === channel.title;

  async function ask(title: string | null) {
    setWorking(true);
    setProblem("");
    const answer = await onRemove(title);
    setWorking(false);
    if (!answer.ok) setProblem(answer.text);
    else if (title === null) setWhat(answer.text);
  }

  if (!what) {
    return (
      <Panel title="Remove this channel">
        <p className={kit.note}>Deletes this channel here for good, with its ideas, guides, numbers and the AI keys made only for it. Your channel on YouTube and your blog are not touched.</p>
        <p className={styles.actions}>
          <Button look="danger" onClick={() => void ask(null)} disabled={busy}>{working ? "Checking…" : "Remove channel…"}</Button>
        </p>
        {problem ? <p className={`${kit.note} ${styles.after}`} role="alert">{problem}</p> : null}
      </Panel>
    );
  }
  return (
    <Panel title="Remove this channel">
      <p className={styles.warn} role="status">{what}</p>
      <div className={`${styles.form} ${styles.one}`}>
        <label className={styles.field}>
          <span className={kit.label}>Type the channel&apos;s name to remove it</span>
          <input className={kit.input} value={typed} maxLength={TITLE_MAX} placeholder={channel.title} autoComplete="off" autoCapitalize="off" spellCheck={false}
            onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
          <small>It cannot be brought back.</small>
        </label>
      </div>
      <p className={styles.actions}>
        <Button look="danger" onClick={() => void ask(typed)} disabled={busy || !matches}>{working ? "Removing…" : "Remove for good"}</Button>
        <Button look="quiet" onClick={() => { setWhat(""); setTyped(""); setProblem(""); }} disabled={busy}>Keep it</Button>
      </p>
      {problem ? <p className={`${kit.note} ${styles.after}`} role="alert">{problem}</p> : null}
    </Panel>
  );
}

// One channel's settings, or a new channel. Nothing is saved until Save.
function ChannelForm({ channel, busy, problem, signinNote, onSave, onSignin, onRemove, onBlogChanged, onBlogSteps, onCancel }: FormProps) {
  const [draft, setDraft] = useState<VideoChannel>(channel);
  const [word, setWord] = useState("");
  const [wordProblem, setWordProblem] = useState("");
  const fresh = !channel.id;
  const sound = draft.languages[0] ?? "en";
  const others = Object.keys(LANGUAGE_TEXT).filter((code) => code !== sound);
  const ready = draft.title.trim().length > 0 && draft.longDays.length > 0 && draft.shortDays.length > 0 && Boolean(draft.longTime) && Boolean(draft.shortTime);
  const set = (change: Partial<VideoChannel>) => setDraft((now) => ({ ...now, ...change }));

  function addWord() {
    const clean = word.trim().toLowerCase().replace(/\s+/g, " ");
    if (!clean) return;
    if (!WORD.test(clean)) {
      setWordProblem("Use letters, digits and spaces only, 2 to 60 long.");
      return;
    }
    if (draft.searchWords.length >= WORDS_MAX && !draft.searchWords.includes(clean)) {
      setWordProblem(`At most ${WORDS_MAX} words.`);
      return;
    }
    if (!draft.searchWords.includes(clean)) set({ searchWords: [...draft.searchWords, clean] });
    setWord("");
    setWordProblem("");
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !ready) return;
    onSave({ ...draft, title: draft.title.trim(), topic: draft.topic.trim(), descriptionLine: draft.descriptionLine.trim() });
  }

  return (
    <form onSubmit={save} noValidate>
      <Stack>
        <PageHead title={fresh ? "New channel" : channel.title} sub={fresh ? "Ideas are gathered for it every morning from 7:00." : "Channel settings"}>
          <Button onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button look="primary" type="submit" disabled={busy || !ready}>{busy ? "Saving…" : fresh ? "Add channel" : "Save"}</Button>
        </PageHead>
        <VideoParts on="channels" />
        {problem ? <StateMessage kind="error" text={problem} /> : null}

        <Panel title="About the channel">
          <div className={styles.form}>
            <label className={styles.field}>
              <span className={kit.label}>Name</span>
              <input className={kit.input} value={draft.title} maxLength={TITLE_MAX} autoFocus={fresh} onChange={(event) => set({ title: event.target.value })} />
            </label>
            <label className={styles.field}>
              <span className={kit.label}>Topic</span>
              <input className={kit.input} value={draft.topic} maxLength={TEXT_MAX} onChange={(event) => set({ topic: event.target.value })} />
              <small>One line. The AI reads it when it looks for ideas.</small>
            </label>
            <label className={styles.field}>
              <span className={kit.label}>Language of the sound</span>
              <select className={kit.input} value={sound} onChange={(event) => set({ languages: [event.target.value, ...draft.languages.filter((code) => code !== event.target.value)] })}>
                {Object.entries(LANGUAGE_TEXT).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
            <div className={styles.field}>
              <span className={kit.label}>Captions and titles also in</span>
              <span className={kit.pills} role="group" aria-label="Captions and titles also in">
                {others.map((code) => {
                  const on = draft.languages.includes(code);
                  return <button key={code} type="button" className={kit.pill} aria-pressed={on} onClick={() => set({ languages: on ? draft.languages.filter((one) => one !== code) : [...draft.languages, code] })}>{LANGUAGE_TEXT[code]}</button>;
                })}
              </span>
            </div>
          </div>
        </Panel>

        <Panel title="Where ideas come from">
          <div className={`${styles.form} ${styles.one}`}>
            <div className={styles.field}>
              <span className={kit.label}>Focus country</span>
              <CountryPills value={countriesOf(draft)} onChange={(countries) => set({ countries })} />
              <small>Whose people the videos are for. Searches, news and view counts are read from there; the one chosen first is the main one.</small>
            </div>
            <div className={styles.field}>
              <label className={kit.label} htmlFor="channel-word">Search words</label>
              <span className={`${kit.pills} ${styles.words}`}>
                {draft.searchWords.map((one) => (
                  <button key={one} type="button" className={kit.pill} aria-pressed="true" aria-label={`Remove ${one}`} onClick={() => set({ searchWords: draft.searchWords.filter((other) => other !== one) })}>{one} ×</button>
                ))}
                <input id="channel-word" className={kit.input} value={word} placeholder="Add a word" maxLength={60}
                  onChange={(event) => setWord(event.target.value)} onBlur={addWord}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === ",") { event.preventDefault(); addWord(); } }} />
              </span>
              {wordProblem ? <small data-bad="true" role="alert">{wordProblem}</small> : null}
              <small>The app reads what people type on YouTube after each word. With no words it uses its own list of money words for India.</small>
            </div>
          </div>
        </Panel>

        <Panel title="Upload days" hint="India time">
          <div className={styles.form}>
            <div className={styles.field}>
              <span className={kit.label}>Long videos</span>
              <DayPills label="Days for long videos" value={draft.longDays} onChange={(days) => set({ longDays: days })} />
              {draft.longDays.length === 0 ? <small data-bad="true">Pick at least one day.</small> : null}
            </div>
            <label className={styles.field}>
              <span className={kit.label}>Public at</span>
              <input className={kit.input} type="time" value={draft.longTime} onChange={(event) => set({ longTime: event.target.value })} />
            </label>
            <div className={styles.field}>
              <span className={kit.label}>Shorts</span>
              <DayPills label="Days for Shorts" value={draft.shortDays} onChange={(days) => set({ shortDays: days })} />
              {draft.shortDays.length === 0 ? <small data-bad="true">Pick at least one day.</small> : null}
            </div>
            <label className={styles.field}>
              <span className={kit.label}>Public at</span>
              <input className={kit.input} type="time" value={draft.shortTime} onChange={(event) => set({ shortTime: event.target.value })} />
            </label>
          </div>
          <p className={`${kit.note} ${styles.after}`}>An approved idea gets the next free day of its kind. One video a day for a channel.</p>
        </Panel>

        <Panel title="How videos are made">
          <div className={`${styles.form} ${styles.one}`}>
            <div className={styles.field}>
              <span className={kit.label}>Videos are animated cartoons</span>
              <span className={kit.pills} role="group" aria-label="Videos are animated cartoons">
                {[false, true].map((on) => (
                  <button key={String(on)} type="button" className={kit.pill} aria-pressed={draft.cartoon === on} onClick={() => set({ cartoon: on })}>{on ? "On" : "Off"}</button>
                ))}
              </span>
              <small>When on, the AI also reads the Cartoon guide: what to install on its computer and how to make the animation.</small>
            </div>
            {draft.id ? <ChannelAiVideo channelId={draft.id} /> : null}
          </div>
        </Panel>

        <Panel title="Every description ends with">
          <div className={`${styles.form} ${styles.one}`}>
            <label className={styles.field}>
              <span className={kit.label}>Fixed line</span>
              <input className={kit.input} value={draft.descriptionLine} maxLength={TEXT_MAX} onChange={(event) => set({ descriptionLine: event.target.value })} />
              <small>The line every video description of this channel ends with.</small>
            </label>
          </div>
        </Panel>

        {fresh ? null : <SigninPanel channel={channel} busy={busy} note={signinNote} onSignin={onSignin} />}

        {fresh ? null : <BlogPanel channel={channel} onChanged={onBlogChanged} onSteps={onBlogSteps} />}

        {fresh ? null : (
          <Panel title={channel.active ? "Pause this channel" : "This channel is paused"}>
            <p className={kit.note}>{channel.active ? "No ideas are gathered for this channel until you turn it on again. Nothing is deleted." : "No ideas are gathered for it. Its ideas and its plan are kept."}</p>
            <p className={styles.actions}>
              <Button onClick={() => onSave({ ...channel, active: !channel.active })} disabled={busy}>{channel.active ? "Pause channel" : "Turn on again"}</Button>
            </p>
          </Panel>
        )}

        {fresh ? null : <RemovePanel channel={channel} busy={busy} onRemove={onRemove} />}
      </Stack>
    </form>
  );
}

// The user's YouTube channels: each has its own ideas, upload days and numbers.
export default function VideoChannels() {
  const { data, loading, error, reload } = useApi<VideoChannelsView>(ENDPOINTS.videoIdeas.channels);
  const router = useRouter();
  const [chosen, choose] = useChosenChannel();
  // "" = the list, "new" = a new channel, else the id of the channel whose settings are open.
  const [editing, setEditing] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [signinNote, setSigninNote] = useState("");
  const [steps, setSteps] = useState<BlogPage | "">("");

  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(""), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  async function save(channel: VideoChannel) {
    setBusy(true);
    setProblem("");
    const result = await apiPost<VideoChannelsView>(ENDPOINTS.videoIdeas.saveChannel, { ...channel, id: channel.id || null });
    setBusy(false);
    if (result.ok && result.data?.savedId) {
      setEditing("");
      setNote(`Saved: ${channel.title}`);
      reload();
      return;
    }
    setProblem(result.ok ? result.data?.note || "It was not saved. Try again." : result.error || "It was not saved. Try again.");
  }

  // Without the name the server only says what would go; with the channel's own name typed back it removes the channel.
  async function remove(channel: VideoChannel, title: string | null): Promise<RemoveAnswer> {
    setBusy(true);
    const result = await apiPost<VideoChannelsView>(ENDPOINTS.videoIdeas.removeChannel, { id: channel.id, title });
    setBusy(false);
    if (result.ok && result.data?.savedId === channel.id) {
      if (chosen === channel.id) choose("");
      setEditing("");
      setNote(result.data.note || `Removed: ${channel.title}`);
      reload();
      return { ok: true, text: "" };
    }
    // A refusal can mean the channel is already gone, so the list is read again.
    if (!result.ok || title !== null) reload();
    if (result.ok && title === null && result.data?.note) return { ok: true, text: result.data.note };
    return { ok: false, text: result.ok ? result.data?.note || "It was not removed. Try again." : result.error || "It was not removed. Try again." };
  }

  // Connect with Google: the server gives Google's page and the browser goes there; Google sends it back to the app's return page.
  async function connect(id: string) {
    setBusy(true);
    setSigninNote("");
    const result = await apiPost<VideoChannelConnect>(ENDPOINTS.videoIdeas.connectChannelYoutube, { id, redirectUri: `${window.location.origin}${GMAIL_CALLBACK_PATH}` });
    const url = result.ok ? result.data?.url : null;
    // Only Google's own sign-in page is opened; the button stays busy while the browser leaves.
    if (url && url.startsWith(GOOGLE_SIGNIN_ROOT)) {
      window.location.assign(url);
      return;
    }
    setBusy(false);
    setSigninNote(result.ok ? result.data?.note || "Google's page could not be opened. Try again." : result.error || "Google's page could not be opened. Try again.");
  }

  // Asks Google about the kept sign-in, or forgets it; the list that comes back is read again so the panel shows the new state.
  async function signin(id: string, what: SigninAct) {
    if (what === "connect") {
      await connect(id);
      return;
    }
    setBusy(true);
    setSigninNote("");
    const result = await apiPost<VideoChannelsView>(what === "check" ? ENDPOINTS.videoIdeas.checkChannelYoutube : ENDPOINTS.videoIdeas.forgetChannelYoutube, { id });
    setBusy(false);
    setSigninNote(result.ok ? result.data?.note || "" : result.error || "It did not work. Try again.");
    if (result.ok) reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Reading the channels…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The channels could not be loaded."} onRetry={reload} />;

  const open = (id: string) => {
    setProblem("");
    setSigninNote("");
    setEditing(id);
  };
  const edited = editing === "new" ? NEW_CHANNEL : data.channels.find((channel) => channel.id === editing);
  if (edited) {
    // The form stays in the page under the steps page, so what was typed is still there on Back.
    return (
      <>
        {steps === "post" ? <BlogSteps onBack={() => setSteps("")} /> : steps === "seo" ? <SeoRules onBack={() => setSteps("")} /> : null}
        <div hidden={steps !== ""}><ChannelForm key={editing} channel={edited} busy={busy} problem={problem} signinNote={signinNote} onSave={(channel) => void save(channel)} onSignin={(what) => void signin(edited.id, what)} onRemove={(title) => remove(edited, title)} onBlogChanged={reload} onBlogSteps={setSteps} onCancel={() => open("")} /></div>
      </>
    );
  }

  return (
    <Stack>
      <PageHead title="Channels" sub="Each channel has its own ideas, upload days and numbers.">
        <Button look="primary" onClick={() => open("new")}>Add channel</Button>
      </PageHead>
      <VideoParts on="channels" />
      {data.channels.length === 0 ? (
        <Panel title="No channel yet">
          <div className={styles.empty}>
            <p className={kit.note}>Add your YouTube channel first. The app then gathers ideas for it every morning from 7:00.</p>
            <Button look="primary" onClick={() => open("new")}>Add channel</Button>
          </div>
        </Panel>
      ) : (
        <div className={styles.grid}>
          {data.channels.map((channel) => (
            <ChannelCard key={channel.id} channel={channel} onSettings={() => open(channel.id)} onIdeas={() => { choose(channel.id); router.push(ROUTES.videoIdeas); }} />
          ))}
        </div>
      )}
      <p className={note ? kit.note : undefined} role="status">{note}</p>
    </Stack>
  );
}
