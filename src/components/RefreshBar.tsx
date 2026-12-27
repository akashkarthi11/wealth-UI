"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";

import styles from "./RefreshBar.module.css";

const PULL_TRIGGER = 60;
const PULL_MAX = 90;
const PULL_START = 10;
const POLL_MS = 2000;
const GIVE_UP_MS = 12000;
const RELOAD_ONLY_MS = 900;
const MINUTE = 60;
const HOUR = 3600;

type Phase = "idle" | "updating" | "done" | "same";

function ago(fetchedAt: string | null, now: number): string {
  if (!fetchedAt) return "";
  const seconds = Math.max(0, Math.round((now - new Date(fetchedAt).getTime()) / 1000));
  if (Number.isNaN(seconds)) return "";
  if (seconds < MINUTE) return `Updated ${seconds} s ago`;
  if (seconds < HOUR) return `Updated ${Math.floor(seconds / MINUTE)} min ago`;
  return "Updated over an hour ago";
}

const dialogOpen = () => document.querySelector('[aria-modal="true"]') !== null;

// "Updated 8 s ago". Pulling the page down (finger or mouse) asks the server for a fresh read at once (the server limits it to once every few seconds), then the page
// asks again every couple of seconds until the read time is newer. Without an endpoint the pull only reloads the screen. The numbers on the page never wait for it.
export default function RefreshBar({ fetchedAt = null, stale = false, endpoint, reload }: { fetchedAt?: string | null; stale?: boolean; endpoint?: string; reload: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [baseline, setBaseline] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [reloadOnly, setReloadOnly] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const updating = startedAt !== null && !reloadOnly && fetchedAt === baseline && now - startedAt < GIVE_UP_MS;

  useEffect(() => {
    if (!updating) return undefined;
    const timer = setInterval(() => {
      if (!document.hidden) reload();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [updating, reload]);

  // A refresh that ends: a newer read time means done; the same time after the wait means nothing newer exists.
  useEffect(() => {
    if (startedAt === null || reloadOnly || error) return;
    if (fetchedAt !== baseline) {
      setPhase("done");
      setStartedAt(null);
    } else if (now - startedAt >= GIVE_UP_MS) {
      setPhase("same");
      setStartedAt(null);
    }
  }, [startedAt, reloadOnly, error, fetchedAt, baseline, now]);

  useEffect(() => {
    if (!reloadOnly) return undefined;
    const timer = setTimeout(() => {
      setReloadOnly(false);
      setStartedAt(null);
      setPhase("done");
    }, RELOAD_ONLY_MS);
    return () => clearTimeout(timer);
  }, [reloadOnly]);

  const refresh = useCallback(async () => {
    setError("");
    setBaseline(fetchedAt);
    setStartedAt(Date.now());
    if (!endpoint) {
      setPhase("updating");
      setReloadOnly(true);
      reload();
      return;
    }
    setPhase("updating");
    const result = await apiPost<unknown>(endpoint, {});
    if (!result.ok) {
      setStartedAt(null);
      setPhase("idle");
      setError(result.error);
    }
  }, [fetchedAt, endpoint, reload]);

  const busy = useRef(false);
  busy.current = updating || reloadOnly;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const [pull, setPull] = useState(0);

  useEffect(() => {
    let startY: number | null = null;
    let engaged = false;
    let distance = 0;
    const swallowClick = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const atTop = (el: EventTarget | null) => {
      if (window.scrollY > 0) return false;
      for (let node = el as HTMLElement | null; node && node !== document.body; node = node.parentElement) {
        if (node.scrollTop > 0) return false;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName) || node.isContentEditable) return false;
      }
      return true;
    };
    const begin = (y: number, target: EventTarget | null) => {
      startY = !busy.current && !dialogOpen() && atTop(target) ? y : null;
      engaged = false;
      distance = 0;
    };
    const move = (y: number) => {
      if (startY === null) return;
      if (dialogOpen() || window.scrollY > 0) {
        startY = null;
        engaged = false;
        distance = 0;
        setPull(0);
        return;
      }
      const delta = y - startY;
      if (!engaged) {
        if (delta < -PULL_START) startY = null;
        else if (delta > PULL_START) engaged = true;
        else return;
      }
      if (startY === null) return;
      distance = Math.max(0, Math.min(PULL_MAX, (delta - PULL_START) * 0.5));
      setPull(distance);
    };
    const end = () => {
      if (startY !== null && engaged) {
        window.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => window.removeEventListener("click", swallowClick, true), 60);
        if (distance >= PULL_TRIGGER) void refreshRef.current();
      }
      startY = null;
      engaged = false;
      distance = 0;
      setPull(0);
    };
    const touchStart = (e: TouchEvent) => begin(e.touches[0].clientY, e.target);
    const touchMove = (e: TouchEvent) => move(e.touches[0].clientY);
    const mouseDown = (e: MouseEvent) => { if (e.button === 0) begin(e.clientY, e.target); };
    const mouseMove = (e: MouseEvent) => { if (e.buttons === 1) move(e.clientY); else if (startY !== null) end(); };
    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    window.addEventListener("mousedown", mouseDown);
    window.addEventListener("mousemove", mouseMove);
    window.addEventListener("mouseup", end);
    return () => {
      window.removeEventListener("touchstart", touchStart);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
      window.removeEventListener("mousedown", mouseDown);
      window.removeEventListener("mousemove", mouseMove);
      window.removeEventListener("mouseup", end);
    };
  }, []);

  const agoText = ago(fetchedAt, now);
  const text = [agoText, updating || reloadOnly || stale ? "updating…" : ""].filter(Boolean).join(" · ");
  const note = phase === "same" ? "Already up to date" : phase === "done" ? "Updated" : "";
  const announce = error ? "" : phase === "updating" ? "Updating" : note;
  const ready = pull >= PULL_TRIGGER;
  return (
    <div className={styles.bar}>
      {pull > 0 ? (
        <span className={styles.pull} style={{ height: pull }} aria-hidden="true">{ready ? "Release to refresh" : "Pull down to refresh"}</span>
      ) : null}
      {error ? <span className={`${styles.text} ${styles.error}`} role="alert">{error}</span> : <span className={styles.text}>{[text, phase === "same" ? "Already up to date" : ""].filter(Boolean).join(" · ")}</span>}
      <span className={styles.sr} role="status" aria-live="polite">{announce}</span>
    </div>
  );
}
