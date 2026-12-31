"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { BLOG_SITE, ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatDay, formatStamp } from "@/lib/format";
import type { BlogPost } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./Blog.module.css";
import { ChevronIcon } from "./icons";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";

const LEAD_MAX = 170;
const TOOL_HEIGHT_MAX = 60000;
const ABOUT = "Tax, saving and investing in India, in simple words. One question in each post, with an example in rupees.";
// The tools that live inside a post, by the names the blog's own menu uses. The others come from the public menu.
const POST_TOOLS = [["SIP Planner", "sip-5000-for-20-years"], ["HRA Tax Check", "hra-calculator-2026-27"], ["PF Withdrawal", "pf-withdrawal-english"]] as const;

interface PublicTool {
  key: string;
  name: string;
}

// A post of the public Rupee Kanakku blog. A post of another channel's blog carries its channel in its address here.
const atHome = (post: BlogPost): boolean => post.url.startsWith(BLOG_SITE);
export const postHref = (post: BlogPost): string => `${ROUTES.blog}/${post.slug}${atHome(post) || !post.channelId ? "" : `?channel=${post.channelId}`}`;

// The posts as rows; each opens inside the app.
export function PostRows({ posts, label }: { posts: BlogPost[]; label: string }) {
  return (
    <RowList
      label={label}
      wrap
      rows={posts.map((post) => ({
        key: `${post.channelId ?? ""}-${post.slug}`,
        href: postHref(post),
        title: post.title,
        sub: `${post.online ? "Online since" : "Goes online"} ${formatStamp(post.onlineAt)}${post.labels[0] ? ` · ${post.labels[0]}` : ""}`,
      }))}
    />
  );
}

// The first lines of a post as plain text. The parser never runs or loads anything.
function leadOf(html: string | null | undefined): string {
  if (!html) return "";
  const text = (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();
  return text.length > LEAD_MAX ? `${text.slice(0, LEAD_MAX).replace(/\s\S*$/, "")}…` : text;
}

function Cards({ posts }: { posts: BlogPost[] }) {
  return (
    <div className={styles.cards}>
      {posts.map((post) => (
        <article key={post.slug} className={styles.card}>
          <small data-next={!post.online}>{post.online ? formatDay(post.onlineAt.slice(0, 10)) : `Goes online ${formatStamp(post.onlineAt)}`}</small>
          <h2><Link href={postHref(post)}>{post.title}</Link></h2>
          <p>{leadOf(post.html)}</p>
          <span className={styles.go} aria-hidden="true">Read</span>
        </article>
      ))}
    </div>
  );
}

const ToolMark = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="5" y="3" width="14" height="18" rx="2.5" />
    <path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" />
  </svg>
);

// The public tools, from the same list the blog reads. Without an answer the tools inside posts stay.
function usePublicTools(): PublicTool[] {
  const [tools, setTools] = useState<PublicTool[]>([]);
  useEffect(() => {
    let left = false;
    fetch("/api/open/blog-menu")
      .then((answer) => (answer.ok ? (answer.json() as Promise<{ items?: { name: string; url: string }[] }>) : null))
      .then((body) => {
        if (left || !body?.items) return;
        setTools(body.items.flatMap(({ name, url }) => {
          const key = /\/(?:p|open)\/([a-z0-9-]+)(?:\.html)?$/.exec(url)?.[1];
          return key ? [{ key, name }] : [];
        }));
      })
      .catch(() => undefined);
    return () => {
      left = true;
    };
  }, []);
  return tools;
}

// A public tool, as the blog shows it: its page tells its height, so there is one scroll bar only.
function Tool({ tool }: { tool: PublicTool }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const onMessage = (event: MessageEvent<{ toolHeight?: unknown } | null>) => {
      if (event.origin !== window.location.origin || !frame.current || event.source !== frame.current.contentWindow) return;
      const tall = event.data?.toolHeight;
      if (typeof tall === "number" && tall > 0) setHeight(Math.min(Math.ceil(tall), TOOL_HEIGHT_MAX));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return (
    <Stack>
      <div>
        <Link href={ROUTES.blog} className={styles.back}><ChevronIcon />All posts</Link>
        <PageHead title={tool.name} sub="The same free tool as on the blog." />
      </div>
      <iframe ref={frame} className={styles.frame} style={height ? { height } : undefined} src={`/open/${tool.key}?embed=1`} title={tool.name} />
    </Stack>
  );
}

// The blogs inside the app, one channel at a time. Rupee Kanakku has the cards, topics and tools of its public blog; another channel's blog is a list of its posts.
export default function Blog() {
  const { data, loading, error, reload } = useApi<BlogPost[]>(ENDPOINTS.blog.view, {});
  const publicTools = usePublicTools();
  const asked = useSearchParams();

  const toolKey = asked.get("tool");
  const tool = publicTools.find((one) => one.key === toolKey);
  if (tool) return <Tool key={tool.key} tool={tool} />;
  if (loading) return <StateMessage kind="loading" text="Loading the blog" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The blog could not be loaded."} onRetry={reload} />;
  if (data.length === 0) {
    return (
      <Stack>
        <PageHead title="Rupee Kanakku" sub={ABOUT} />
        <StateMessage kind="empty" text="No posts yet. A post appears here once it is scheduled." />
      </Stack>
    );
  }

  // One entry per channel that has posts, in the server's order: the oldest channel first.
  const channels = [...new Map(data.map((post) => [post.channelId ?? "", post.channelTitle || "Rupee Kanakku"]))];
  const wantedChannel = asked.get("channel") ?? "";
  const channelId = channels.some(([id]) => id === wantedChannel) ? wantedChannel : channels[0][0];
  const title = channels.find(([id]) => id === channelId)?.[1] ?? "Rupee Kanakku";
  const mine = data.filter((post) => (post.channelId ?? "") === channelId);
  const switcher = channels.length > 1 ? (
    <nav className={styles.row} aria-label="Channels">
      {channels.map(([id, name]) => (
        <Link key={id} href={id === channels[0][0] ? ROUTES.blog : `${ROUTES.blog}?channel=${id}`} className={styles.pill} aria-current={id === channelId ? "true" : undefined}>{name}<small>{data.filter((post) => (post.channelId ?? "") === id).length}</small></Link>
      ))}
    </nav>
  ) : null;

  if (!mine.some(atHome)) {
    return (
      <Stack>
        <PageHead title={title} sub="The posts of this channel's blog, as the app has them." />
        <div className={styles.menu}>{switcher}</div>
        <Panel title={title} hint="newest first"><PostRows posts={mine} label={`Posts of ${title}`} /></Panel>
        <p className={kit.note}>A post opens inside the app. The Wealth tools stay with Rupee Kanakku.</p>
      </Stack>
    );
  }

  const count = new Map<string, number>();
  mine.forEach((post) => post.labels.forEach((label) => count.set(label, (count.get(label) ?? 0) + 1)));
  const topics = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const wanted = asked.get("topic") ?? "";
  const topic = count.has(wanted) ? wanted : "";
  const shown = topic ? mine.filter((post) => post.labels.includes(topic)) : mine;
  const online = shown.filter((post) => post.online);
  // The server lists the newest first; the next one to go online belongs on top here.
  const scheduled = shown.filter((post) => !post.online).reverse();
  const postTools = POST_TOOLS.filter(([, slug]) => mine.some((post) => post.slug === slug));

  return (
    <Stack>
      <PageHead title={topic || title} sub={topic ? "All posts on this topic." : ABOUT} />
      <div className={styles.menu}>
        {switcher}
        <nav className={styles.row} aria-label="Topics">
          <Link href={ROUTES.blog} className={styles.pill} aria-current={topic ? undefined : "true"}>All posts<small>{mine.length}</small></Link>
          {topics.map(([label, posts]) => (
            <Link key={label} href={`${ROUTES.blog}?topic=${encodeURIComponent(label)}`} className={styles.pill} aria-current={label === topic ? "true" : undefined}>{label}<small>{posts}</small></Link>
          ))}
        </nav>
        {postTools.length + publicTools.length > 0 ? (
          <nav className={styles.row} aria-label="Wealth tools">
            <b>Wealth tools</b>
            {postTools.map(([name, slug]) => <Link key={slug} href={`${ROUTES.blog}/${slug}`} className={styles.pill}><ToolMark />{name}</Link>)}
            {publicTools.map(({ key, name }) => <Link key={key} href={`${ROUTES.blog}?tool=${key}`} className={styles.pill}><ToolMark />{name}</Link>)}
          </nav>
        ) : null}
      </div>
      {online.length > 0 ? <Cards posts={online} /> : null}
      {scheduled.length > 0 ? (
        <>
          <div className={styles.nextHead}>
            <h2>Scheduled</h2>
            <p>Not public until their time.</p>
          </div>
          <Cards posts={scheduled} />
        </>
      ) : null}
    </Stack>
  );
}
