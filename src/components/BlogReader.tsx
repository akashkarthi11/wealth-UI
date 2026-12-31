"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { BlogPost } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { PostRows, postHref } from "./Blog";
import styles from "./Blog.module.css";
import { LinkButton } from "./Button";
import Chip from "./Chip";
import { ChevronIcon, PlayIcon } from "./icons";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";

const MORE_SHOWN = 5;
const HEIGHT_MAX = 60000;
const VIDEO_PLAYER = "https://www.youtube.com/embed/";

// The post's own page. It runs in a closed frame (no same-origin): its scripts work, but cannot reach the app, the sign-in or the money data.
const frameOf = (html: string) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><base target="_blank"><link rel="stylesheet" href="/blog-frame/post.css"></head><body><article><div><div class="post">${html}</div></div></article><script src="/blog-frame/post.js"></script></body></html>`;

interface FrameMessage {
  blogHeight?: unknown;
  blogOpen?: unknown;
}

function Video({ post }: { post: BlogPost }) {
  const [playing, setPlaying] = useState(false);
  if (!post.videoId || !post.online) return null;
  if (playing) {
    return <iframe className={styles.player} data-wide={!post.videoTall} src={`${VIDEO_PLAYER}${encodeURIComponent(post.videoId)}?autoplay=1`} title={`Video: ${post.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
  }
  return (
    <button type="button" className={styles.watch} onClick={() => setPlaying(true)}>
      <span className={styles.play} aria-hidden="true"><PlayIcon /></span>
      <span><b>Watch the video</b><small>{post.videoTall ? "Short, plays here" : "Plays here"}</small></span>
    </button>
  );
}

// "https://name.blogspot.com/2026/12/post.html" -> "https://name.blogspot.com/".
const blogRoot = (url: string): string => url.replace(/^http:/, "https:").replace(/^(https:\/\/[^/]+\/).*$/, "$1");

// One post, read inside the app: the menu stays, and links to other posts of the same blog open here too.
export default function BlogReader({ slug }: { slug: string }) {
  const router = useRouter();
  // A post of another channel's blog is asked for with its channel; Rupee Kanakku' posts need none.
  const channelId = useSearchParams().get("channel") ?? "";
  const { data: post, loading, error, reload } = useApi<BlogPost>(ENDPOINTS.blog.post, channelId ? { slug, channelId } : { slug });
  const { data: all } = useApi<BlogPost[]>(ENDPOINTS.blog.view, {});
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  const doc = useMemo(() => (post?.html ? frameOf(post.html) : ""), [post?.html]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<FrameMessage | null>) => {
      if (!frame.current || event.source !== frame.current.contentWindow || !event.data) return;
      const { blogHeight, blogOpen } = event.data;
      if (typeof blogHeight === "number" && blogHeight > 0) setHeight(Math.min(Math.ceil(blogHeight), HEIGHT_MAX));
      if (typeof blogOpen === "string" && post && blogOpen.startsWith(blogRoot(post.url))) {
        const target = all?.find((one) => one.url.replace(/^http:/, "https:") === blogOpen.split(/[?#]/)[0]);
        if (target) router.push(postHref(target));
        else window.open(blogOpen, "_blank", "noopener,noreferrer");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [all, post, router]);

  const back = <Link href={channelId ? `${ROUTES.blog}?channel=${channelId}` : ROUTES.blog} className={styles.back}><ChevronIcon />All posts</Link>;
  if (loading) return <StateMessage kind="loading" text="Opening the post" />;
  if (error || !post) return <Stack>{back}<StateMessage kind="error" text="This post could not be opened." onRetry={reload} /></Stack>;

  const more = (all ?? []).filter((one) => one.online && one.slug !== slug && (one.channelId ?? "") === (post.channelId ?? "")).slice(0, MORE_SHOWN);
  return (
    <Stack>
      <div>
        {back}
        <PageHead title={post.title} sub={post.online ? `Online since ${formatStamp(post.onlineAt)}` : `Goes online ${formatStamp(post.onlineAt)}. It is not public until then.`} />
        <div className={styles.chips}>
          <Chip tone={post.online ? "pos" : "warn"}>{post.online ? "Online" : "Scheduled"}</Chip>
          {post.labels.map((label) => <Chip key={label}>{label}</Chip>)}
        </div>
      </div>
      <div className={styles.read}>
        {doc ? <iframe ref={frame} className={styles.frame} style={height ? { height } : undefined} srcDoc={doc} title={post.title} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" /> : <StateMessage kind="empty" text="This post has no text." />}
        <aside className={styles.side}>
          <div className={styles.video}><Video post={post} /></div>
          {more.length > 0 ? <Panel title="More posts"><PostRows posts={more} label="More posts" /></Panel> : null}
          {post.online ? <LinkButton href={post.url} wide newTab>Open on the public blog</LinkButton> : null}
        </aside>
      </div>
    </Stack>
  );
}
