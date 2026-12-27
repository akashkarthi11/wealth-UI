"use client";

import { useEffect, useRef, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatBytes } from "@/lib/format";
import { sendChunks } from "@/lib/movieUpload";
import type { Movie, MovieList, MovieTicket } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import Button, { LinkButton } from "./Button";
import Chip, { type ChipTone } from "./Chip";
import kit from "./Kit.module.css";
import Meter from "./Meter";
import styles from "./MovieUpload.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Seg from "./Seg";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

type Action = "archive" | "restore" | "delete";

const STATUS_TONE: Partial<Record<Movie["status"], ChipTone>> = { ready: "pos", failed: "neg", uploading: "warn" };
const GB = 1024 * 1024 * 1024;
const POLL_MS = 3000;
const quality = (m: Movie) => (m.height ? `${m.height >= 1080 ? "Full HD · " : ""}${m.width}×${m.height}` : "") + (m.videoCodec ? ` · ${m.videoCodec}` : "");
const hevc = (m: Movie) => /^(hev|hvc)/i.test(m.videoCodec ?? "");
const when = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : `${date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })} ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })} IST`;
};
const titleOf = (fileName: string) => fileName.replace(/\.(mp4|webm)$/i, "").replace(/[._]+/g, " ").trim().slice(0, 200);

// Admin: the movies kept on the BSS movie disk, the upload box (file in 16 MB chunks, or a link), and Archive, Restore and Delete forever.
export default function MovieUpload() {
  const movies = useApi<MovieList>(ENDPOINTS.movies.list);
  const [sure, setSure] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<"file" | "link">("file");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{ id: string; saved: number; total: number } | null>(null);
  const stop = useRef<AbortController | null>(null);
  const resumeFor = useRef<Movie | null>(null);
  const resumeInput = useRef<HTMLInputElement | null>(null);
  const reload = movies.reload;
  const uploading = (movies.data?.rows ?? []).some((m) => m.status === "uploading");

  useEffect(() => {
    if (!uploading) return;
    const timer = window.setInterval(reload, POLL_MS);
    return () => window.clearInterval(timer);
  }, [uploading, reload]);

  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  // Fetches a ticket, then lets the browser save the file straight from the movie server (no Vercel transfer).
  async function download(movie: Movie, kind: "original" | "mp3" = "original") {
    setMessage(null);
    const ticket = await apiPost<MovieTicket>(ENDPOINTS.movies.ticket, { id: movie.id, scope: "download" });
    if (!ticket.ok || !ticket.data || !ticket.data.baseUrl) {
      setMessage({ ok: false, text: ticket.error || "The video address is not set up, so the file cannot be downloaded." });
      return;
    }
    window.location.href = `${ticket.data.baseUrl}/wealth-service/api/v1/movie-files/${movie.id}/stream?t=${encodeURIComponent(ticket.data.ticket)}&download=${kind === "mp3" ? "mp3" : "1"}`;
    setMessage({ ok: true, text: kind === "mp3" ? "MP3 download started: the server makes it as it goes, so it can take a few minutes. If it fails, another MP3 is being made: try again in a minute." : "Download started: check your browser downloads." });
  }

  async function act(movie: Movie, action: Action) {
    if (action === "delete" && sure !== movie.id) {
      setSure(movie.id);
      return;
    }
    setSure("");
    setBusy(true);
    setMessage(null);
    if (action === "delete" && progress?.id === movie.id) stop.current?.abort();
    const result = await apiPost<MovieList>(ENDPOINTS.movies.action, { id: movie.id, action });
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: action === "archive" ? "Archived." : action === "restore" ? "Restored." : "Deleted for good." });
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  // Sends the file from the byte the server holds, then asks the BSS to check it.
  async function run(movie: Movie, source: File, from: number) {
    setSending(true);
    setProgress({ id: movie.id, saved: from, total: source.size });
    const ticket = await apiPost<MovieTicket>(ENDPOINTS.movies.ticket, { id: movie.id, scope: "upload" });
    if (!ticket.ok || !ticket.data) {
      setMessage({ ok: false, text: ticket.error });
    } else if (!ticket.data.baseUrl) {
      setMessage({ ok: false, text: "The video address is not set up yet, so the file cannot be sent. The video stays in the list as uploading: cancel it, or resume once the address is ready." });
    } else {
      const control = new AbortController();
      stop.current = control;
      const result = await sendChunks({
        file: source,
        movieId: movie.id,
        baseUrl: ticket.data.baseUrl,
        ticket: ticket.data.ticket,
        from,
        signal: control.signal,
        onProgress: (saved) => setProgress({ id: movie.id, saved, total: source.size }),
        resync: async () => (await apiPost<MovieList>(ENDPOINTS.movies.list)).data?.rows.find((r) => r.id === movie.id)?.uploadedBytes ?? null,
      });
      if (!result.ok) {
        setMessage({ ok: false, text: `${result.error}. ${result.saved > 0 ? "What arrived is kept: use Resume and pick the same file." : ""}` });
      } else {
        const done = await apiPost<Movie>(ENDPOINTS.movies.uploadComplete(movie.id));
        setMessage(done.ok && done.data?.status === "ready" ? { ok: true, text: "The video is ready." } : { ok: false, text: done.data?.errorText || done.error || "The video could not be checked." });
        setFile(null);
        setTitle("");
      }
    }
    setSending(false);
    setProgress(null);
    reload();
  }

  async function sendFile() {
    const limit = movies.data?.maxFileBytes ?? 5 * GB;
    if (!file || !title.trim()) return;
    if (!/\.(mp4|webm)$/i.test(file.name)) return setMessage({ ok: false, text: "Pick an MP4 (H.264) or WebM file." });
    if (file.size > limit) return setMessage({ ok: false, text: `The file is larger than ${formatBytes(limit)}.` });
    setMessage(null);
    const started = await apiPost<Movie>(ENDPOINTS.movies.uploadStart, { title: title.trim(), fileName: file.name, sizeBytes: file.size });
    if (!started.ok || !started.data) return setMessage({ ok: false, text: started.error });
    reload();
    await run(started.data, file, 0);
  }

  async function sendLink() {
    if (!title.trim() || !url.trim()) return;
    setBusy(true);
    setMessage(null);
    const result = await apiPost<Movie>(ENDPOINTS.movies.link, { title: title.trim(), url: url.trim() });
    setBusy(false);
    if (result.ok) {
      setMessage({ ok: true, text: result.data?.youtubeId ? "The YouTube video is added. Host it from Relax Party." : "The BSS is downloading it. The list shows the progress." });
      setUrl("");
      setTitle("");
      reload();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  function pickResume(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    const movie = resumeFor.current;
    event.target.value = "";
    if (!chosen || !movie) return;
    if (chosen.size !== movie.sizeBytes) return setMessage({ ok: false, text: "That is not the same file: its size differs from the one being uploaded." });
    void run(movie, chosen, movie.uploadedBytes);
  }

  const data = movies.data;
  const severalOwners = new Set((data?.rows ?? []).map((m) => m.ownerName ?? "")).size > 1;
  const used = data ? Math.min(100, Math.round((data.usedBytes / data.quotaBytes) * 100)) : 0;
  const percent = progress ? Math.min(100, Math.round((progress.saved / progress.total) * 100)) : 0;

  const ready = data ? data.rows.filter((m) => m.status === "ready").length : 0;

  return (
    <Stack>
      <PageHead title="Relax" sub="Everyone sees every ready video and can host it; you manage your own (an admin manages all). Host one in Relax Party. Archive hides a video from parties and keeps the file; Delete forever frees the space. There is no due date." />
      {data ? (
        <StatRow
          items={[
            { label: "Videos", value: data.rows.length, sub: `${ready} ready to watch` },
            { label: "Space used", value: formatBytes(data.usedBytes), sub: `${used}% of ${formatBytes(data.quotaBytes)}` },
            { label: "Free on the disk", value: formatBytes(data.freeBytes), sub: `One file up to ${formatBytes(data.maxFileBytes)}` },
          ]}
        />
      ) : null}
      <Panel title="Videos">
        {movies.loading && !data ? <StateMessage kind="loading" text="Loading the videos" /> : null}
        {movies.error && !data ? <StateMessage kind="error" text={movies.error} onRetry={movies.reload} /> : null}
        {data ? (
          <>
            <Meter value={used} label={`${used}% of the video quota used`} thin />
            {data.rows.length === 0 ? <div className={styles.none}><StateMessage kind="empty" text="No video yet." /></div> : null}
            <ul className={styles.list}>
              {data.rows.map((m) => {
                const mine = progress?.id === m.id;
                const shown = mine ? progress.saved : m.uploadedBytes;
                const total = m.sizeBytes;
                const done = total > 0 ? Math.min(100, Math.round((shown / total) * 100)) : 0;
                return (
                  <li key={m.id} className={styles.item}>
                    <div className={styles.top}>
                      <span className={styles.title}>{m.title}</span>
                      <Chip tone={STATUS_TONE[m.status]}>{m.status}</Chip>
                    </div>
                    <span className={styles.meta}>{m.youtubeId ? "YouTube video" : total > 0 ? formatBytes(total) : "size not known yet"}{quality(m) ? ` · ${quality(m)}` : ""} · {m.sourceType === "link" ? "from a link · " : ""}{when(m.createdAt)}{severalOwners && m.ownerName ? ` · by ${m.ownerName}` : ""}</span>
                    {m.status === "uploading" ? (
                      <>
                        <Meter value={done} label={`${done}% uploaded`} />
                        <span className={styles.meta}>{formatBytes(shown)}{total > 0 ? ` of ${formatBytes(total)}` : " downloaded"}</span>
                      </>
                    ) : null}
                    {m.errorText ? <span className={styles.meta}>{m.errorText}</span> : null}
                    {m.status === "ready" && hevc(m) ? <span className={styles.meta}>H.265 video: plays only in browsers that support it (recent Chrome or Edge with a capable graphics chip, Safari). Others show a black picture.</span> : null}
                    <div className={styles.actions}>
                      {m.status === "ready" ? <LinkButton href={ROUTES.partyWatch} small look="primary">Host a party</LinkButton> : null}
                      {m.status === "ready" && !m.youtubeId ? <Button small disabled={busy} onClick={() => download(m)}>Download original</Button> : null}
                      {m.status === "ready" && !m.youtubeId ? <Button small disabled={busy} onClick={() => download(m, "mp3")}>Download MP3</Button> : null}
                      {m.status === "ready" && m.canManage !== false ? <Button small disabled={busy} onClick={() => act(m, "archive")}>Archive</Button> : null}
                      {m.status === "archived" && m.canManage !== false ? <Button small disabled={busy} onClick={() => act(m, "restore")}>Restore</Button> : null}
                      {m.status === "uploading" && m.canManage !== false && m.sourceType === "file" && !sending ? (
                        <Button small disabled={busy} onClick={() => { resumeFor.current = m; resumeInput.current?.click(); }}>Resume</Button>
                      ) : null}
                      {m.canManage !== false ? <Button small look="danger" disabled={busy} onClick={() => act(m, "delete")}>{sure === m.id ? "Tap again to delete" : m.status === "uploading" ? "Cancel upload" : "Delete forever"}</Button> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
        {message ? <p className={styles.message} role="status" data-ok={message.ok ? "true" : "false"}>{message.text}</p> : null}
        <input ref={resumeInput} className={styles.hidden} type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={pickResume} aria-label="Pick the same file to resume" />
      </Panel>
      <Panel title="Add a video" hint="A file up to 5 GB (MP4 with H.264, or WebM) or a link. It plays as uploaded, so Full HD stays Full HD.">
        <Seg label="Add a video from" options={[{ key: "file", label: "File" }, { key: "link", label: "Link" }]} value={tab} onChange={setTab} />
        <div className={styles.upload}>
          <input className={kit.input} type="text" placeholder="Title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" disabled={sending} />
          {tab === "file" ? (
            <>
              <input
                className={kit.file}
                type="file"
                accept="video/mp4,video/webm,.mp4,.webm"
                aria-label="Video file"
                disabled={sending}
                onChange={(e) => {
                  const chosen = e.target.files?.[0] ?? null;
                  setFile(chosen);
                  if (chosen && !title.trim()) setTitle(titleOf(chosen.name));
                }}
              />
              {sending && progress ? (
                <>
                  <Meter value={percent} label={`${percent}% uploaded`} />
                  <span className={styles.meta}>{percent}% · {formatBytes(progress.saved)} of {formatBytes(progress.total)}. Keep this page open.</span>
                  <span className={styles.submit}><Button onClick={() => stop.current?.abort()}>Pause</Button></span>
                </>
              ) : (
                <span className={styles.submit}><Button look="primary" disabled={!file || !title.trim() || busy} onClick={sendFile}>Upload</Button></span>
              )}
            </>
          ) : (
            <>
              <input className={kit.input} type="url" placeholder="Link to an MP4 / WebM file or a YouTube video" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Video link" />
              <span className={styles.submit}><Button look="primary" disabled={!url.trim() || !title.trim() || busy} onClick={sendLink}>Add link</Button></span>
              <p className={styles.note}>A YouTube link is added to the list and plays from YouTube in a party (nothing is saved on the server). Any other link: the BSS fetches the file itself; only public http or https links work, and one transfer runs at a time.</p>
            </>
          )}
        </div>
      </Panel>
    </Stack>
  );
}
