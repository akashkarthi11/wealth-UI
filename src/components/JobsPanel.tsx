"use client";

import { ChangeEvent, FormEvent, useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { ENDPOINTS } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import type { JobAlertResult, JobLink, JobPosting, JobResumeSuggestion, JobSearch } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import form from "./AddAccountForm.module.css";
import Button, { LinkButton } from "./Button";
import Grid from "./Grid";
import styles from "./JobsPanel.module.css";
import kit from "./Kit.module.css";
import { Ring } from "./Meter";
import Mono from "./Mono";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import StatRow from "./StatRow";

const RESUME_MAX_BYTES = 2 * 1024 * 1024;
const MODES = [
  { value: "any", label: "Any" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];
const SITE_NAME: Record<JobLink["site"], string> = { naukri: "Naukri", linkedin: "LinkedIn" };
const SOURCE_NAME: Record<string, string> = { "naukri-alert": "Your Naukri alert", "linkedin-alert": "Your LinkedIn alert" };

const toList = (text: string) => text.split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
const toNumber = (text: string) => (text.trim() === "" ? null : Number(text));
const asText = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

// Base64 of a file without the data: prefix.
function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });
}

interface Answers {
  role: string;
  others: string;
  years: string;
  skills: string;
  places: string;
  mode: string;
  salary: string;
  notice: string;
}

const EMPTY: Answers = { role: "", others: "", years: "", skills: "", places: "", mode: "any", salary: "", notice: "" };

function fromSearch(data: JobSearch): Answers {
  const p = data.profile;
  if (!p) return EMPTY;
  return { role: p.targetRole, others: p.otherRoles.join(", "), years: asText(p.experienceYears), skills: p.skills.join(", "), places: p.locations.join(", "), mode: p.workMode, salary: asText(p.expectedSalaryLakh), notice: asText(p.noticeDays) };
}

function Questions({ data, onSaved }: { data: JobSearch; onSaved: (next: JobSearch) => void }) {
  const [a, setA] = useState<Answers>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setA(fromSearch(data)), [data]);

  const set = (key: keyof Answers) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setA({ ...a, [key]: event.target.value });
    setMessage(null);
  };

  async function pickResume(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || file.size > RESUME_MAX_BYTES) {
      setMessage({ ok: false, text: "Choose a PDF of 2 MB or less." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiPost<JobResumeSuggestion>(ENDPOINTS.jobSearch.parseResume, { contentBase64: await readBase64(file) });
      if (!result.ok || !result.data) {
        setMessage({ ok: false, text: result.error || "Something went wrong." });
        return;
      }
      const s = result.data;
      if (!s) {
        setMessage({ ok: false, text: "The file could not be read." });
        return;
      }
      const merged = Array.from(new Set([...toList(a.skills), ...s.skills]));
      setA({ ...a, role: a.role || s.targetRole || "", years: a.years || asText(s.experienceYears), skills: merged.join(", ") });
      setMessage({ ok: true, text: "Suggestions added from your resume. Check them, then save." });
    } catch {
      setMessage({ ok: false, text: "The file could not be read." });
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (a.role.trim() === "") {
      setMessage({ ok: false, text: "Tell us the kind of job you want." });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await apiPost<JobSearch>(ENDPOINTS.jobSearch.save, {
      targetRole: a.role, otherRoles: toList(a.others), experienceYears: toNumber(a.years), skills: toList(a.skills), locations: toList(a.places),
      workMode: a.mode, expectedSalaryLakh: toNumber(a.salary), noticeDays: toNumber(a.notice),
    });
    setBusy(false);
    if (!result.ok || !result.data) {
      setMessage({ ok: false, text: result.error || "Something went wrong." });
      return;
    }
    setMessage({ ok: true, text: "Saved." });
    onSaved(result.data);
  }

  async function clear() {
    if (busy) return;
    setBusy(true);
    const result = await apiPost<JobSearch>(ENDPOINTS.jobSearch.clear);
    setBusy(false);
    if (!result.ok || !result.data) {
      setMessage({ ok: false, text: result.error || "Something went wrong." });
      return;
    }
    setMessage({ ok: true, text: "Your job answers were deleted." });
    onSaved(result.data);
  }

  const field = (id: keyof Answers, label: string, hint?: string, inputMode?: "decimal" | "numeric") => (
    <div className={form.row}>
      <label className={form.label} htmlFor={`job-${id}`}>{label}</label>
      <input id={`job-${id}`} className={form.input} type="text" inputMode={inputMode} autoComplete="off" value={a[id]} onChange={set(id)} />
      {hint ? <small className={form.hint}>{hint}</small> : null}
    </div>
  );

  return (
    <form className={styles.form} onSubmit={save} noValidate>
      <div className={form.pair}>
        {field("role", "Kind of job you want", "For example: Java Developer")}
        {field("others", "Other titles to include", "Up to 2, separated by commas")}
        {field("years", "Years of experience", undefined, "decimal")}
        {field("places", "Preferred places", "Up to 5, separated by commas. Empty means anywhere.")}
        <div className={form.row}>
          <label className={form.label} htmlFor="job-mode">Work mode</label>
          <select id="job-mode" className={form.input} value={a.mode} onChange={set("mode")}>
            {MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
          </select>
          <small className={form.hint}>Used for LinkedIn searches</small>
        </div>
        {field("salary", "Expected salary (lakh a year)", "Optional", "decimal")}
        {field("notice", "Notice period (days)", "Optional", "numeric")}
      </div>
      {field("skills", "Key skills", "Separated by commas")}
      <div className={form.row}>
        <label className={form.label} htmlFor="job-resume">Resume (PDF, optional)</label>
        <input id="job-resume" className={kit.file} type="file" accept="application/pdf,.pdf" onChange={pickResume} disabled={busy} />
        <small className={form.hint}>Read once to suggest a title, years and skills. The file is not kept.</small>
      </div>
      <div className={form.actions}>
        {message ? <span className={message.ok ? undefined : form.error} role="status">{message.text}</span> : <span />}
        <span className={form.buttons}>
          {data.profile ? <button type="button" className={form.secondary} onClick={clear} disabled={busy}>Delete my answers</button> : null}
          <button type="submit" className={form.primary} disabled={busy}>{busy ? "Working…" : "Save and find jobs"}</button>
        </span>
      </div>
    </form>
  );
}

// The collected postings: how well each fits, who offers it, a button to the original advertisement and one to hide it.
function Postings({ items, onChange }: { items: JobPosting[]; onChange: (next: JobSearch) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function hide(id: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await apiPost<JobSearch>(ENDPOINTS.jobSearch.hide, { id });
    setBusy(false);
    if (!result.ok || !result.data) {
      setError(result.error || "Something went wrong.");
      return;
    }
    onChange(result.data);
  }

  return (
    <>
      {error ? <p className={form.error} role="status">{error}</p> : null}
      <RowList
        wrap
        label="Jobs for you"
        rows={items.map((job) => ({
          key: job.id,
          lead: <Ring value={job.score} label={`Fits your answers ${job.score}%`} size={42}>{job.score}</Ring>,
          title: job.title,
          sub: `${[SOURCE_NAME[job.source ?? ""], job.company, job.location].filter(Boolean).join(" · ")}${job.postedOn ? ` · posted ${formatDay(job.postedOn)}` : ""}`,
          action: (
            <>
              <LinkButton href={job.url} small newTab>Open</LinkButton>
              <Button look="quiet" small onClick={() => hide(job.id)} disabled={busy}>Hide</Button>
            </>
          ),
        }))}
      />
    </>
  );
}

// The Job search screen: a few questions, an optional resume, then search cards that open Naukri or LinkedIn in a new tab.
export default function JobsPanel() {
  const { data, loading, error, reload } = useApi<JobSearch>(ENDPOINTS.jobSearch.get);
  const [current, setCurrent] = useState<JobSearch | null>(null);
  const [alertBusy, setAlertBusy] = useState(false);
  const [alertNote, setAlertNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setCurrent(data), [data]);

  async function checkAlerts() {
    if (alertBusy) return;
    setAlertBusy(true);
    setAlertNote(null);
    const result = await apiPost<JobAlertResult>(ENDPOINTS.jobSearch.fetchAlerts);
    setAlertBusy(false);
    if (!result.ok || !result.data) {
      setAlertNote({ ok: false, text: result.error || "Your email could not be read. Connect Gmail in My connections first." });
      return;
    }
    setCurrent(result.data.search);
    setAlertNote({ ok: true, text: result.data.mails === 0 ? "No Naukri or LinkedIn emails found in the last 30 days." : `Read ${result.data.mails} emails and found ${result.data.jobs} jobs.` });
  }

  if (loading && !current) return <StateMessage kind="loading" text="Loading your job search…" />;
  if (error || !current) return <StateMessage kind="error" text={error || "Job search could not be loaded."} onRetry={reload} />;

  const answers = (
    <Panel title="Your answers" hint="Used to build the searches and to rank the jobs. Nothing is applied for you.">
      <Questions data={current} onSaved={setCurrent} />
    </Panel>
  );
  const best = current.postings.reduce((top, job) => Math.max(top, job.score), 0);

  return (
    <Stack>
      <PageHead title="Job search" sub="Answer a few questions and we build searches for you on Naukri and LinkedIn. Nothing is applied for you.">
        <Button onClick={checkAlerts} disabled={alertBusy}>{alertBusy ? "Reading…" : "Check my email"}</Button>
      </PageHead>
      {current.profile === null ? answers : (
        <StatRow
          items={[
            { label: "Jobs for you", value: current.postings.length, sub: current.profile.targetRole },
            { label: "Best fit", value: current.postings.length > 0 ? `${best}%` : "–", sub: "Against your answers" },
            { label: "Searches ready", value: current.links.length, sub: "On Naukri and LinkedIn" },
          ]}
        />
      )}
      {alertNote ? <p className={alertNote.ok ? styles.note : form.error} role="status">{alertNote.text}</p> : null}
      <Grid split="left">
        <Panel title="Jobs for you" hint="Collected every night from a licensed job feed (Adzuna), plus jobs from your own Naukri and LinkedIn alert emails, ranked against your answers. Each one opens the original advertisement.">
          {current.profile === null ? (
            <p className={styles.note}>Save your answers above to see jobs that fit.</p>
          ) : current.postings.length === 0 ? (
            <p className={styles.note}>No collected jobs fit yet. New jobs arrive every night, and answers saved today are searched from tonight.</p>
          ) : (
            <Postings items={current.postings} onChange={setCurrent} />
          )}
        </Panel>
        <Panel title="Search more" hint={current.links.length > 0 ? "Each one opens the live search on that site in a new tab." : undefined}>
          {current.links.length === 0 ? (
            <p className={styles.note}>Save your answers above and your searches appear here.</p>
          ) : (
            <RowList
              label="Search more"
              rows={current.links.map((link) => ({
                key: link.url,
                lead: <Mono name={SITE_NAME[link.site]} />,
                title: link.title,
                sub: `${SITE_NAME[link.site]} · ${link.location || "Anywhere"}`,
                action: <LinkButton href={link.url} small newTab>Open</LinkButton>,
              }))}
            />
          )}
        </Panel>
      </Grid>
      {current.profile === null ? null : answers}
    </Stack>
  );
}
