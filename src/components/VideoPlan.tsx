"use client";

import type { VideoIdea } from "@/lib/types";

import { type MakeVideo, WAY_TEXT } from "./VideoMaking";

import Panel from "./Panel";
import styles from "./VideoPlan.module.css";

const DAY_MS = 86_400_000;
const DAYS_SHOWN = 14;
const DAYS_SEARCHED = 90;
const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const INDIA_TIME = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const INDIA_DAY = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" });
const KIND = { long: "Long video", short: "Short" } as const;
// The weekdays a channel uploads on (0 = Sunday). Usual: Tuesday and Friday for a long video, Wednesday and Saturday for a short.
export interface Slots {
  long: readonly number[];
  short: readonly number[];
}
export const USUAL_SLOTS: Slots = { long: [2, 5], short: [3, 6] };

export type PlanState = "scheduled" | "waiting" | "urgent";

const at = (day: string): Date => new Date(`${day}T00:00:00Z`);
const plus = (day: string, days: number): string => new Date(at(day).getTime() + days * DAY_MS).toISOString().slice(0, 10);
const isSlot = (day: string, format: VideoIdea["format"], slots: Slots): boolean => (slots[format] ?? []).includes(at(day).getUTCDay());

export const weekday = (day: string | null): string => (day ? WEEKDAY.format(at(day)) : "");

// The day a video goes out: the one set on YouTube, else the planned one.
export const dayOf = (idea: VideoIdea): string | null => (idea.publishAt ? INDIA_DAY.format(new Date(idea.publishAt)) : idea.plannedOn);

// YouTube has made it public: its time has come, or it went up without one and its day is here.
export function isPublic(idea: VideoIdea): boolean {
  if (idea.status !== "uploaded") return false;
  return idea.publishAt ? new Date(idea.publishAt).getTime() <= Date.now() : Boolean(idea.plannedOn && idea.plannedOn <= INDIA_DAY.format(new Date()));
}

// Green: on YouTube. Red: not there yet and its day is tomorrow or earlier. Grey: not there yet, still time.
export function planState(idea: VideoIdea, today: string): PlanState {
  if (idea.status === "uploaded") return "scheduled";
  return idea.plannedOn && idea.plannedOn <= plus(today, 1) ? "urgent" : "waiting";
}

export function planText(idea: VideoIdea): string {
  if (idea.status !== "uploaded") return "Not scheduled";
  if (isPublic(idea)) return "Public";
  return idea.publishAt ? `Scheduled ${INDIA_TIME.format(new Date(idea.publishAt))}` : "Uploaded";
}

// Which video a day with several shows: one that is due and not scheduled, then the next to go public, then the rest.
const rank = (idea: VideoIdea, today: string): number => (planState(idea, today) === "urgent" ? 0 : idea.status === "uploaded" && !isPublic(idea) ? 1 : 2);

// The next days of this kind that have no video yet. The server checks the day again when it is saved.
export function freeDays(ideas: VideoIdea[], today: string, format: VideoIdea["format"], count: number, slots: Slots = USUAL_SLOTS): string[] {
  const taken = new Set(ideas.filter((idea) => idea.status === "approved" || idea.status === "built").map((idea) => idea.plannedOn));
  return Array.from({ length: DAYS_SEARCHED }, (_, n) => plus(today, n + 1)).filter((day) => isSlot(day, format, slots) && !taken.has(day)).slice(0, count);
}

// The next two weeks: the video of each day and whether it is scheduled, and the upload days still free. A phone shows only those days, side by side.
export default function VideoPlan({ ideas, today, onOpen, slots = USUAL_SLOTS, making }: { ideas: VideoIdea[]; today: string; onOpen: (idea: VideoIdea) => void; slots?: Slots; making?: Map<string, MakeVideo> }) {
  // The set times filming may start, for planned videos of this channel not yet on YouTube.
  const starts = ideas.map((idea) => ({ idea, at: idea.status === "approved" ? making?.get(idea.id)?.filmAt ?? null : null })).filter((one) => one.at);
  const planned = ideas.filter((idea) => dayOf(idea) && ["approved", "built", "uploaded"].includes(idea.status));
  const days = Array.from({ length: DAYS_SHOWN }, (_, n) => plus(today, n));
  const inView = planned.filter((idea) => days.includes(dayOf(idea) ?? ""));
  const live = inView.filter(isPublic).length;
  const scheduled = inView.filter((idea) => idea.status === "uploaded").length - live;
  const hint = inView.length === 0 ? "No video planned yet." : `${live ? `${live} public, ` : ""}${scheduled} scheduled, ${inView.length - live - scheduled} still to schedule.`;
  return (
    <Panel title="Next two weeks" hint={hint}>
      <ol className={styles.strip} aria-label="Next two weeks">
        {days.map((day, n) => {
          const all = planned.filter((one) => dayOf(one) === day).sort((a, b) => rank(a, today) - rank(b, today) || (a.publishAt ?? "").localeCompare(b.publishAt ?? ""));
          const idea = all[0];
          const free = !idea && n > 0 ? (isSlot(day, "long", slots) ? "Long" : isSlot(day, "short", slots) ? "Short" : "") : "";
          const filming = starts.filter((one) => one.at?.slice(0, 10) === day);
          const state = idea ? planState(idea, today) : free ? (n === 1 ? "urgent" : "free") : filming.length ? "film" : "rest";
          const way = idea && idea.status === "approved" ? making?.get(idea.id)?.makeAs : undefined;
          return (
            <li key={day} data-state={state}>
              <small>{n === 0 ? "Today" : weekday(day)} <b>{at(day).getUTCDate()}</b></small>
              {idea ? (
                <button type="button" onClick={() => onOpen(idea)}>
                  <span>{idea.title}</span>
                  <em>{all.length > 1 ? `${all.length} videos this day` : `${KIND[idea.format] ?? idea.format}${way ? ` · ${WAY_TEXT[way]}` : ""}`}<strong>{planText(idea)}</strong></em>
                </button>
              ) : null}
              {free ? <span className={styles.free}><strong>{n === 1 ? "No video yet" : "Free"}</strong><em>{free}</em></span> : null}
              {filming.map((one) => <span key={one.idea.id} className={styles.film}>Filming starts {one.at?.slice(11, 16)}: {one.idea.title}</span>)}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
