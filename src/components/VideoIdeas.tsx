"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatStamp } from "@/lib/format";
import type { VideoChannel, VideoChannelsView, VideoIdea, VideoIdeaSource, VideoIdeaTrend, VideoIdeasView } from "@/lib/types";
import { useApi, whenVisible } from "@/lib/useApi";

import formStyles from "./AddAccountForm.module.css";
import Button, { LinkButton } from "./Button";
import ChannelReports from "./ChannelReport";
import Chip from "./Chip";
import cardStyles from "./ConnectionCard.module.css";
import Facts, { type Fact } from "./Facts";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import { ChannelSwitch, FocusCountry, VIDEO_CHANNELS_ROUTE, VideoParts, dayWords, useChosenChannel } from "./VideoChannelBar";
import styles from "./VideoIdeas.module.css";
import { MakeChoices, type MakeChoice, type MakeDevice, type MakeVideo, WAY_TEXT, makeDevices, useMaking } from "./VideoMaking";
import VideoPlan, { type Slots, USUAL_SLOTS, dayOf, freeDays, planState, planText, weekday } from "./VideoPlan";

const POLL_MS = 4000;
const NOTE_MS = 6000;
const TITLE_MAX = 100;
const ANGLE_MAX = 400;
// A cartoon channel takes the whole story. The server has the same limit.
const STORY_MAX = 30000;
const URGENCY_TEXT = { this_week: "Best this week", this_month: "Best this month", evergreen: "Good any time" } as const;
const FORMAT_TEXT = { long: "Long video", short: "Short" } as const;
// Until a channel says otherwise.
const USUAL_DAYS = { long: [2, 5], short: [3, 6] };
const STATUS_TEXT = { proposed: "To decide", approved: "Approved", rejected: "Rejected", expired: "Expired", built: "Video made", uploaded: "Uploaded" } as const;
const LEVEL_TEXT = { high: "High", medium: "Medium", low: "Low" } as const;
const LEVEL_TONE = { high: "pos", medium: "line", low: undefined } as const;
const FREE_DAYS_SHOWN = 4;
const SHARED_PROVIDERS = `${ROUTES.myConnections}?tab=common`;
const STORIES_SHOWN_MAX = 100;
const VIDEO_LINK = "https://youtu.be/";
// Views the Indian way: 25K, 4.2L, 1.2Cr.
const COMPACT = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const views = (count: number | null | undefined) => `${COMPACT.format(count ?? 0)} views`;
type Decision = "approve" | "reject" | "reopen";
type Format = "long" | "short";
type Tab = "proposed" | "approved" | "history";

// What a call made from a form came to: done, or the reason nothing was saved.
interface Outcome {
  done: boolean;
  problem: string;
}

interface OwnIdea {
  title: string;
  angle: string;
  format: Format;
  plannedOn: string;
}

const longDay = (day: string | null): string => (day ? `${weekday(day)}, ${formatDay(day)}` : "");
const countOf = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

// The three figures behind the level: what people watch, how many made one, and the news.
function trendFigures(trend: VideoIdeaTrend): Fact[] {
  const figures: Fact[] = [];
  if (trend.videoData) {
    figures.push(trend.topVideoUrl ? { label: "Most watched", value: COMPACT.format(trend.topVideoViews ?? 0), sub: "views, one video" } : { label: "Most watched", value: "None", sub: "no video found" });
    figures.push({ label: "New videos", value: trend.videos7 ?? 0, sub: `in 7 days, ${views(trend.views7)}` });
  }
  if (typeof trend.stories === "number") {
    figures.push({ label: "In the news", value: trend.stories >= STORIES_SHOWN_MAX ? `${STORIES_SHOWN_MAX}+` : trend.stories, sub: `${trend.stories === 1 ? "story" : "stories"} in ${countOf(trend.storyDays, "day", "days")}` });
  }
  return figures;
}

// The rest of the counted facts, each only when it has something to say.
function trendNotes(trend: VideoIdeaTrend): string {
  const notes: string[] = [];
  if (trend.videoData) notes.push(trend.bigChannels30 ? `${countOf(trend.bigChannels30, "big channel", "big channels")} made one in 30 days` : "No big channel made one in 30 days");
  if (trend.topStories > 0) notes.push("In today's top business stories");
  if (trend.search) notes.push(`Trending on Google: “${trend.search}”`);
  if (typeof trend.deadlineDays === "number") notes.push(trend.deadlineDays <= 0 ? "The date is today" : `The date is in ${countOf(trend.deadlineDays, "day", "days")}`);
  return notes.join(" · ");
}

function Trend({ trend }: { trend: VideoIdeaTrend }) {
  const figures = trendFigures(trend);
  const notes = trendNotes(trend);
  return (
    <>
      {figures.length > 0 ? <div className={styles.figures}><Facts items={figures} wrap /></div> : null}
      {notes ? <p className={styles.sub}>{notes}</p> : null}
    </>
  );
}

function Source({ source }: { source: VideoIdeaSource }) {
  const when = source.date ? formatDay(source.date) : "";
  if (source.kind === "video" && source.url) {
    return (
      <li>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
        <small className={styles.sub}>{["YouTube", source.publisher, typeof source.views === "number" ? views(source.views) : "", when].filter(Boolean).join(" · ")}</small>
      </li>
    );
  }
  if (source.kind === "suggest") {
    return (
      <li>
        {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">“{source.title}”</a> : <>“{source.title}”</>}
        <small className={styles.sub}>What people type on YouTube</small>
      </li>
    );
  }
  if (source.kind === "search") {
    return (
      <li>
        “{source.title}”
        <small className={styles.sub}>{["Trending search", source.publisher, when].filter(Boolean).join(" · ")}</small>
      </li>
    );
  }
  if (source.kind === "news" && source.url) {
    return (
      <li>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
        <small className={styles.sub}>{[source.publisher, when].filter(Boolean).join(" · ")}</small>
      </li>
    );
  }
  return (
    <li>
      {source.title}
      <small className={styles.sub}>{when}</small>
    </li>
  );
}

interface IdeaProps {
  idea: VideoIdea;
  today: string;
  // The next days of its kind with no video yet.
  free: string[];
  open: boolean;
  busy: boolean;
  onToggle: () => void;
  onDecide: (id: string, decision: Decision) => void;
  onPlan: (id: string, day: string) => Promise<Outcome>;
  onEdit: (id: string, title: string, angle: string) => Promise<Outcome>;
  // The channel makes cartoons: the text may be the whole story.
  cartoon: boolean;
  // How and where a planned video is made; absent while the server is older than this screen.
  making?: MakeVideo;
  devices: MakeDevice[];
  makeBusy: boolean;
  makeNote: string;
  onMake: (id: string, choice: MakeChoice) => Promise<boolean>;
}

function stateOf(idea: VideoIdea): string {
  if (idea.status === "approved") return idea.plannedOn ? longDay(idea.plannedOn) : "No day yet";
  if (idea.status === "uploaded") return [planText(idea), longDay(dayOf(idea))].filter(Boolean).join(", ");
  if (idea.status === "proposed") return URGENCY_TEXT[idea.urgency] ?? idea.urgency;
  return STATUS_TEXT[idea.status] ?? idea.status;
}

// Another upload day: the next free ones as buttons, or any day from the calendar.
function DayPicker({ idea, today, free, busy, onPlan, onClose }: { idea: VideoIdea; today: string; free: string[]; busy: boolean; onPlan: IdeaProps["onPlan"]; onClose: () => void }) {
  const [day, setDay] = useState(idea.plannedOn ?? "");
  const [problem, setProblem] = useState("");

  async function save(picked: string) {
    if (busy || !picked) return;
    const outcome = await onPlan(idea.id, picked);
    setProblem(outcome.problem);
    if (outcome.done) onClose();
  }

  return (
    <form className={styles.move} noValidate onSubmit={(event) => { event.preventDefault(); void save(day); }}>
      <b>Pick the upload day</b>
      <div className={kit.pills} role="group" aria-label="Next free days">
        {free.map((one) => <button key={one} type="button" className={`${kit.pill} ${styles.freeDay}`} disabled={busy} onClick={() => void save(one)}>{longDay(one)}</button>)}
      </div>
      <label className={formStyles.label} htmlFor={`day-${idea.id}`}>Another day</label>
      <div className={styles.moveRow}>
        <input id={`day-${idea.id}`} className={`${formStyles.input} ${styles.day}`} type="date" min={today} value={day} onChange={(event) => setDay(event.target.value)} />
        <Button type="submit" disabled={busy || !day || day === idea.plannedOn}>Save day</Button>
        <Button look="quiet" onClick={onClose} disabled={busy}>Cancel</Button>
      </div>
      {problem ? <p className={`${cardStyles.error} ${styles.problem}`} role="alert">{problem}</p> : null}
    </form>
  );
}

// The owner's own words for an idea not yet made: its title and what it will say.
function EditIdea({ idea, cartoon, busy, onEdit, onClose }: { idea: VideoIdea; cartoon: boolean; busy: boolean; onEdit: IdeaProps["onEdit"]; onClose: () => void }) {
  const most = cartoon ? STORY_MAX : ANGLE_MAX;
  const [title, setTitle] = useState(idea.title);
  const [angle, setAngle] = useState(idea.angle ?? "");
  const [problem, setProblem] = useState("");
  const same = title.trim() === idea.title && angle.trim() === (idea.angle ?? "");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !title.trim() || same) return;
    const outcome = await onEdit(idea.id, title.trim(), angle.trim());
    if (outcome.done) onClose();
    else setProblem(outcome.problem);
  }

  return (
    <form className={styles.move} data-edit={idea.id} noValidate onSubmit={save}>
      <b>Edit this idea</b>
      <div className={formStyles.row}>
        <label className={formStyles.label} htmlFor={`edit-title-${idea.id}`}>Title of the video</label>
        <input id={`edit-title-${idea.id}`} className={formStyles.input} value={title} maxLength={TITLE_MAX} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className={formStyles.row}>
        <label className={formStyles.label} htmlFor={`edit-angle-${idea.id}`}>What it will say</label>
        <textarea id={`edit-angle-${idea.id}`} className={`${formStyles.input} ${styles.area}`} rows={cartoon ? 14 : 6} value={angle} maxLength={most} aria-describedby={`edit-left-${idea.id}`} onChange={(event) => setAngle(event.target.value)} />
        <p className={formStyles.hint} id={`edit-left-${idea.id}`}>{cartoon ? "Write the whole story: scenes, characters and what they say. " : ""}{angle.length.toLocaleString("en-IN")} of {most.toLocaleString("en-IN")} characters</p>
      </div>
      {problem ? <p className={`${cardStyles.error} ${styles.problem}`} role="alert">{problem}</p> : null}
      <div className={styles.actions}>
        <Button look="primary" type="submit" disabled={busy || !title.trim() || same}>Save</Button>
        <Button look="quiet" onClick={onClose} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

// One idea as a row: its title, demand and day, with the main buttons beside it. Opened, it shows what it will say and the evidence.
function Idea({ idea, today, free, open, busy, onToggle, onDecide, onPlan, onEdit, cartoon, making, devices, makeBusy, makeNote, onMake }: IdeaProps) {
  const [moving, setMoving] = useState(false);
  const [editing, setEditing] = useState(false);
  // Only an idea still to decide or planned; a made or rejected one keeps its words.
  const canEdit = idea.status === "proposed" || idea.status === "approved";
  const edit = canEdit && !editing ? <Button onClick={() => setEditing(true)} disabled={busy}>Edit</Button> : null;
  const own = idea.origin === "manual";
  const trend = idea.trend ?? null;
  const details = `idea-${idea.id}`;
  const reject = <Button onClick={() => onDecide(idea.id, "reject")} disabled={busy}>Reject</Button>;

  return (
    <li className={styles.row} id={`row-${idea.id}`}>
      <div className={styles.rowTop}>
        <button type="button" className={styles.rowOpen} onClick={onToggle} aria-expanded={open} aria-controls={details}>
          <b>{idea.title}</b>
          <span className={styles.meta}>
            {own ? <Chip>Your idea</Chip> : trend ? <Chip tone={LEVEL_TONE[trend.level]}>{LEVEL_TEXT[trend.level] ?? trend.level} {trend.videoData ? "demand" : "news heat"}</Chip> : null}
            <span className={styles.when} data-state={idea.status === "approved" || idea.status === "uploaded" ? planState(idea, today) : undefined}>{stateOf(idea)}{idea.status === "approved" && planState(idea, today) === "urgent" ? ", not scheduled" : ""}</span>
            <span>{FORMAT_TEXT[idea.format] ?? idea.format}</span>
            {making && idea.status === "approved" ? <span>{WAY_TEXT[making.makeAs]} · {makeDevices(making, devices)}</span> : null}
            {trend?.videoData && trend.topVideoUrl ? <span>{views(trend.topVideoViews)} on the top video</span> : null}
          </span>
        </button>
        {idea.status === "proposed" ? (
          <div className={styles.quick}>
            <Button look="primary" onClick={() => onDecide(idea.id, "approve")} disabled={busy}>Approve</Button>
            {reject}
          </div>
        ) : null}
        {idea.status === "approved" && !(open && moving) ? (
          <div className={styles.quick}>
            <Button onClick={() => { setMoving(true); if (!open) onToggle(); }} disabled={busy}>Change day</Button>
          </div>
        ) : null}
      </div>
      {open ? (
        <div className={styles.more} id={details}>
          {moving && idea.status === "approved" ? <DayPicker idea={idea} today={today} free={free} busy={busy} onPlan={onPlan} onClose={() => setMoving(false)} /> : null}
          {making && idea.status === "approved" ? (
            <div className={styles.proof}>
              <h3>How and where it is made</h3>
              <MakeChoices key={JSON.stringify([making.makeAs, making.filmOn, making.filmAt, making.joinIn, making.aiMark, making.devicesGone, making.fps, making.lengthSeconds, making.charactersBy, making.characters])} video={making} devices={devices} busy={makeBusy} note={makeNote} onSave={(choice) => onMake(idea.id, choice)} />
            </div>
          ) : null}
          {editing && canEdit ? <EditIdea idea={idea} cartoon={cartoon} busy={busy} onEdit={onEdit} onClose={() => setEditing(false)} />
            : idea.angle ? idea.angle.length > ANGLE_MAX ? <details className={styles.story}><summary>Read the whole story</summary><p className={styles.angle}>{idea.angle}</p></details> : <p className={styles.angle}>{idea.angle}</p> : null}
          {idea.whyNow ? <p className={styles.why}><b>Why now</b> {idea.whyNow}</p> : null}
          {trend ? <Trend trend={trend} /> : null}
          {trend?.topVideoUrl || idea.sources.length > 0 ? (
            <div className={styles.proof}>
              <h3>{idea.status === "proposed" ? "Check before you approve" : "Where it came from"}</h3>
              <ul className={styles.sources}>
                {trend?.topVideoUrl ? (
                  <li>
                    <a href={trend.topVideoUrl} target="_blank" rel="noopener noreferrer">{trend.topVideoTitle || "The most watched video"}</a>
                    <small className={styles.sub}>{["Most watched on YouTube", trend.topVideoChannel, views(trend.topVideoViews)].filter(Boolean).join(" · ")}</small>
                  </li>
                ) : null}
                {idea.sources.map((source) => <Source key={`${source.kind}:${source.url || source.title}`} source={source} />)}
              </ul>
            </div>
          ) : null}
          <p className={styles.sub}>{own ? "Added" : "Found"} {formatDay(idea.foundOn)}</p>
          {idea.status === "uploaded" && idea.videoId ? <p><a className={styles.link} href={`${VIDEO_LINK}${idea.videoId}`} target="_blank" rel="noopener noreferrer">Open on YouTube</a></p> : null}
          {idea.status === "proposed" && edit ? <div className={styles.actions}>{edit}</div> : null}
          {idea.status === "approved" ? (
            <div className={styles.actions}>
              {edit}
              <Button onClick={() => onDecide(idea.id, "reopen")} disabled={busy}>Back to ideas</Button>
              {reject}
            </div>
          ) : null}
          {idea.status === "rejected" ? <div className={styles.actions}><Button onClick={() => onDecide(idea.id, "reopen")} disabled={busy}>Bring back</Button></div> : null}
        </div>
      ) : null}
    </li>
  );
}

// The owner's own idea: a title is enough. It goes straight to Approved, on the day picked or the next free one.
function OwnIdeaForm({ today, busy, slotText, onAdd, onClose }: { today: string; busy: boolean; slotText: Record<Format, string>; onAdd: (idea: OwnIdea) => Promise<Outcome>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [angle, setAngle] = useState("");
  const [format, setFormat] = useState<Format>("long");
  const [day, setDay] = useState("");
  const [problem, setProblem] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !title.trim()) return;
    const outcome = await onAdd({ title: title.trim(), angle: angle.trim(), format, plannedOn: day });
    if (outcome.done) onClose();
    else setProblem(outcome.problem);
  }

  return (
    <form className={styles.own} onSubmit={save} noValidate>
      <div className={formStyles.row}>
        <label className={formStyles.label} htmlFor="own-idea-title">Title of the video</label>
        <input id="own-idea-title" className={formStyles.input} value={title} maxLength={TITLE_MAX} autoFocus placeholder="Should I stop my SIP when the market falls?" onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className={formStyles.row}>
        <label className={formStyles.label} htmlFor="own-idea-angle">What it will say (optional)</label>
        <textarea id="own-idea-angle" className={`${formStyles.input} ${styles.area}`} rows={3} value={angle} maxLength={ANGLE_MAX} onChange={(event) => setAngle(event.target.value)} />
      </div>
      <div className={formStyles.pair}>
        <div className={formStyles.row}>
          <label className={formStyles.label} htmlFor="own-idea-format">Kind</label>
          <select id="own-idea-format" className={formStyles.input} value={format} onChange={(event) => setFormat(event.target.value === "short" ? "short" : "long")}>
            <option value="long">{FORMAT_TEXT.long}</option>
            <option value="short">{FORMAT_TEXT.short}</option>
          </select>
        </div>
        <div className={formStyles.row}>
          <label className={formStyles.label} htmlFor="own-idea-day">Day to upload (optional)</label>
          <input id="own-idea-day" className={formStyles.input} type="date" min={today} value={day} onChange={(event) => setDay(event.target.value)} />
        </div>
      </div>
      <p className={formStyles.hint}>{day ? "It goes to Planned on the day you picked." : `With no day, it gets the next free ${slotText[format]}.`}</p>
      {problem ? <p className={`${cardStyles.error} ${styles.problem}`} role="alert">{problem}</p> : null}
      <div className={styles.actions}>
        <Button look="primary" type="submit" disabled={busy || !title.trim()}>Add to the plan</Button>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

function lastRunLine(view: VideoIdeasView): string {
  if (view.running) return "The AI is reading this week's money news. This takes up to two minutes.";
  if (!view.lastRunAt) return "No run yet. The first one starts at 7:00 in the morning, or press Gather now.";
  const when = formatStamp(view.lastRunAt);
  if (view.lastRunStatus === "failed") return `Last run ${when} did not finish. ${view.lastRunNote || ""}`.trim();
  const kept = view.lastRunKept ?? 0;
  return `Last run ${when}: ${view.lastRunHeadlines ?? 0} headlines read, ${kept} new ${kept === 1 ? "idea" : "ideas"}. ${view.lastRunNote || ""}`.trim();
}

// Video ideas for the owner's explainer channel. The AI agent proposes topics from the week's money news; each one shows the headlines it came from. The owner can add an own idea too.
// Nothing is made or uploaded from this screen: approving only puts the idea on the plan with a day.
export default function VideoIdeas() {
  const [chosen, choose] = useChosenChannel();
  // The body names the channel; none = the first one.
  const asked = chosen ? { id: chosen } : undefined;
  const { data, loading, error, reload } = useApi<VideoIdeasView>(ENDPOINTS.videoIdeas.view, asked);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState("");
  const [note, setNote] = useState("");
  const [tab, setTab] = useState<Tab>("proposed");
  const [openId, setOpenId] = useState("");
  const making = useMaking();
  const made = new Map((making.view?.videos ?? []).map((one) => [one.id, one]));
  const devices = making.view?.devices ?? [];
  const running = data?.running === true;
  const failed = data?.lastRunStatus === "failed";

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(whenVisible(reload), POLL_MS);
    return () => clearInterval(timer);
  }, [running, reload]);

  // A remembered channel that is no longer the user's: back to the first one.
  useEffect(() => {
    if (error && chosen) choose("");
  }, [error, chosen, choose]);

  // The confirmation floats over the list, so it goes away by itself.
  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(""), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  // local = the form that made the call shows the outcome itself.
  async function act(endpoint: string, body?: unknown, local = false, doneText?: (view: VideoIdeasView) => string): Promise<Outcome> {
    setBusy(true);
    setActionError("");
    setNote("");
    const result = await apiPost<VideoIdeasView>(endpoint, body);
    setBusy(false);
    const said = result.ok ? result.data?.note || "" : result.error || "It did not work. Try again.";
    if (!local) {
      if (result.ok) setNote(said || (result.data ? doneText?.(result.data) ?? "" : ""));
      else setActionError(said);
    } else if (result.ok && !said && result.data) {
      setNote(doneText?.(result.data) ?? "");
    }
    reload();
    return { done: result.ok && !said, problem: said };
  }

  // The owner's new title and text for an idea; the owner route of Render laptops carries the call.
  async function edit(id: string, title: string, angle: string): Promise<Outcome> {
    setBusy(true);
    setActionError("");
    setNote("");
    const result = await apiPost<{ ok?: boolean; note?: string }>(ENDPOINTS.videoIdeas.renderCloud, { call: "idea-edit", data: { ideaId: id, title, angle } });
    setBusy(false);
    const done = result.ok && result.data?.ok === true;
    if (done) setNote(`Saved: ${title}`);
    reload();
    return { done, problem: done ? "" : (result.ok ? result.data?.note : result.error) || "It was not saved. Try again." };
  }

  // The channel with its new focus countries; everything else on it stays as it is.
  async function focus(next: VideoChannel) {
    setBusy(true);
    setActionError("");
    setNote("");
    const result = await apiPost<VideoChannelsView>(ENDPOINTS.videoIdeas.saveChannel, next);
    setBusy(false);
    if (result.ok && result.data?.savedId) setNote("Saved. The next ideas are gathered for these countries.");
    else setActionError(result.ok ? result.data?.note || "It was not saved. Try again." : result.error || "It was not saved. Try again.");
    reload();
  }

  if (loading && !data) return <StateMessage kind="loading" text="Reading the video ideas…" />;
  if (error || !data) return <StateMessage kind="error" text={error || "Video ideas could not be loaded."} onRetry={reload} />;

  const channels = data.channels ?? [];
  const channel = channels.find((one) => one.id === data.channelId) ?? null;
  if (!channel) {
    return (
      <Stack>
        <PageHead title="Video ideas" sub="Ideas are gathered for a channel." />
        <VideoParts on="ideas" />
        <Panel title="No channel yet">
          <p className={kit.note}>Add your YouTube channel first. The app then gathers ideas for it every morning from 7:00.</p>
          <p className={styles.actions}><LinkButton look="primary" href={VIDEO_CHANNELS_ROUTE}>Add channel</LinkButton></p>
        </Panel>
      </Stack>
    );
  }
  const days = { long: channel.longDays.length ? channel.longDays : USUAL_DAYS.long, short: channel.shortDays.length ? channel.shortDays : USUAL_DAYS.short };
  // The calendar counts weekdays from Sunday = 0.
  const slots: Slots = channel.longDays.length || channel.shortDays.length ? { long: days.long.map((day) => day % 7), short: days.short.map((day) => day % 7) } : USUAL_SLOTS;
  const slotText = { long: dayWords(days.long), short: dayWords(days.short) };
  const channelBody = { id: channel.id };

  // The day comes from the server's answer, so the line never promises a day that was not saved.
  const plannedLine = (view: VideoIdeasView, match: (idea: VideoIdea) => boolean): string => {
    const idea = view.ideas.find((one) => one.status === "approved" && match(one));
    return idea?.plannedOn ? `Planned for ${longDay(idea.plannedOn)}: ${idea.title}` : "";
  };
  const decide = (id: string, decision: Decision) => {
    const title = data.ideas.find((idea) => idea.id === id)?.title ?? "";
    void act(ENDPOINTS.videoIdeas.decide, { id, decision }, false, (view) =>
      decision === "approve" ? plannedLine(view, (idea) => idea.id === id) : decision === "reject" ? `Rejected: ${title}. You can bring it back from History.` : `Back in To decide: ${title}`);
  };
  const plan = (id: string, day: string) => act(ENDPOINTS.videoIdeas.decide, { id, decision: "plan", plannedOn: day }, true, (view) => plannedLine(view, (idea) => idea.id === id));
  const add = (idea: OwnIdea) => act(ENDPOINTS.videoIdeas.add, { ...idea, channelId: channel.id }, true, (view) => plannedLine(view, (one) => one.origin === "manual" && one.title === idea.title));
  // Strongest trend first; an idea with no trend goes last, and a tie keeps the order the ideas came in.
  const proposed = data.ideas.filter((idea) => idea.status === "proposed").sort((a, b) => (b.trend?.score ?? -1) - (a.trend?.score ?? -1));
  const approved = data.ideas.filter((idea) => idea.status === "approved").sort((a, b) => (a.plannedOn || "9999").localeCompare(b.plannedOn || "9999"));
  // Uploaded videos first, newest day on top; then the rest in the order they came.
  const uploaded = data.ideas.filter((idea) => idea.status === "uploaded").sort((a, b) => (b.plannedOn || "").localeCompare(a.plannedOn || ""));
  const history = [...uploaded, ...data.ideas.filter((idea) => !["proposed", "approved", "uploaded"].includes(idea.status))];
  const tabs: { key: Tab; label: string; ideas: VideoIdea[]; none: string }[] = [
    { key: "proposed", label: "To decide", ideas: proposed, none: "No idea is waiting." },
    { key: "approved", label: "Planned", ideas: approved, none: "Nothing planned yet. Approve an idea and it gets the next free day." },
    { key: "history", label: "History", ideas: history, none: "Nothing here yet." },
  ];
  const shown = tabs.find((one) => one.key === tab) ?? tabs[0];
  // A day pressed in the plan opens its idea below and brings the row into view.
  const openIdea = (idea: VideoIdea) => {
    setTab(idea.status === "approved" ? "approved" : "history");
    setOpenId(idea.id);
    requestAnimationFrame(() => document.getElementById(`row-${idea.id}`)?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <Stack>
      <PageHead title="Video ideas" sub={data.agentReady && !running && !failed ? lastRunLine(data) : undefined}>
        <Button onClick={() => setAdding(true)} disabled={busy || adding}>Add my own</Button>
        <Button onClick={() => void act(ENDPOINTS.videoIdeas.gather, channelBody)} disabled={busy || running || !data.agentReady || !channel.active}>{running ? "Gathering…" : "Gather now"}</Button>
      </PageHead>
      <VideoParts on="ideas" />
      <ChannelSwitch channels={channels} value={channel.id} onChange={(id) => { choose(id); setOpenId(""); setAdding(false); }} disabled={busy} />
      <FocusCountry channel={channel} onChange={(countries) => void focus({ ...channel, countries })} disabled={busy || running} />
      {channel.active ? null : <StateMessage kind="empty" text="This channel is paused, so no ideas are gathered for it. Turn it on again in Channels." />}
      {data.agentReady && (running || failed) ? <StateMessage kind={running ? "loading" : "error"} text={lastRunLine(data)} /> : null}
      {actionError ? <StateMessage kind="error" text={actionError} /> : null}
      {data.agentReady ? null : <StateMessage kind="empty" text="The AI agent is not set up, so no ideas can be gathered. Add it in Connections (provider ai-agent) and turn it on. You can still add your own ideas." />}
      {adding ? <Panel title="Add my own idea"><OwnIdeaForm today={data.today} busy={busy} slotText={slotText} onAdd={add} onClose={() => setAdding(false)} /></Panel> : null}

      <ChannelReports reports={data.reports ?? []} />

      <VideoPlan ideas={data.ideas} today={data.today} onOpen={openIdea} slots={slots} making={made} />

      <div className={kit.pills} role="group" aria-label="Which ideas to show">
        {tabs.map((one) => (
          <button key={one.key} type="button" className={kit.pill} aria-pressed={one.key === shown.key} onClick={() => { setTab(one.key); setOpenId(""); }}>
            {one.label} <span className={kit.pillCount}>{one.ideas.length}</span>
          </button>
        ))}
      </div>

      <section className={styles.card} aria-label={shown.label}>
        {shown.ideas.length === 0 ? <StateMessage kind="empty" text={shown.none} /> : (
          <ul className={styles.rows}>
            {shown.ideas.map((idea) => (
              <Idea key={`${idea.id}:${idea.status}`} idea={idea} today={data.today} busy={busy} open={openId === idea.id}
                free={idea.status === "approved" ? freeDays(data.ideas, data.today, idea.format, FREE_DAYS_SHOWN, slots) : []}
                onToggle={() => setOpenId((now) => (now === idea.id ? "" : idea.id))} onDecide={decide} onPlan={plan} onEdit={edit} cartoon={channel.cartoon}
                making={made.get(idea.id)} devices={devices} makeBusy={making.busy} makeNote={openId === idea.id ? making.note : ""} onMake={(id, choice) => making.run("make-save", { ideaId: id, ...choice })} />
            ))}
          </ul>
        )}
      </section>
      <p className={note ? styles.note : styles.noNote} role="status">{note}</p>

      {data.youtubeReady ? null : (
        <p className={styles.sub}>
          YouTube check is off: the level comes from the news only. To also count what people watch, add a YouTube Data API key in{" "}
          <Link className={styles.link} href={SHARED_PROVIDERS}>Connections › Shared providers</Link> (YouTube Data API).
        </p>
      )}
      <details className={styles.how}>
        <summary>How this works</summary>
        <p>Every morning at 7:00 the AI reads what people type in YouTube&apos;s search box about the channel&apos;s topic in its focus countries, and this week&apos;s news there, and proposes topics for explainer videos. The YouTube figures count videos of 4 to 20 minutes, not Shorts.</p>
        <p>An approved idea gets the first free day: {slotText.long} for a long video, {slotText.short} for a short. One video a day. The days are set in Channels.</p>
        <p>In the calendar, green is a video on YouTube, public or with the time it goes public, grey is one not scheduled yet, and red is one not scheduled whose day is tomorrow or earlier, or an upload day tomorrow with no video.</p>
        <p>The YouTube report counts every public video of the plan about every three hours. The blog report comes once a day from the laptop. YouTube and Google give searches two to three days late.</p>
        <p>An AI idea nobody approves in 5 days is removed by itself, and the same title is not proposed again. Rejected ideas show for 30 days. Nothing is made or uploaded from here.</p>
      </details>
    </Stack>
  );
}
