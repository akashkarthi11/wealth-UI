"use client";

import { useEffect, useState } from "react";

import { apiPost } from "@/lib/api";
import { BLOG_SITE, ENDPOINTS, GMAIL_CALLBACK_PATH, GOOGLE_SIGNIN_ROOT, ROUTES } from "@/lib/constants";
import type { BlogPost, ChannelBlog, ChannelBlogPost, VideoChannel, VideoChannelConnect, VideoChannelsView } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { PostRows } from "./Blog";
import Button, { LinkButton } from "./Button";
import Chip, { type ChipTone } from "./Chip";
import kit from "./Kit.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import Stack from "./Stack";
import StateMessage from "./StateMessage";
import ai from "./VideoAi.module.css";
import { VideoParts, dayAndTime } from "./VideoChannelBar";
import styles from "./VideoChannels.module.css";

const FAILED = "It did not work. Try again.";
// How many of the laptop's newest posts the channel's settings list; the rest are under More, Blog.
const LAPTOP_POSTS_SHOWN = 5;
const POST_RULES = [
  "A title of 100 letters or fewer, not in capitals, no “!!” or “??”",
  "At least two words of the title in the first paragraph",
  "The answer first, in a paragraph before the first heading",
  "At least two headings",
  "This video, embedded once; no script and no other frame",
  "1 to 3 topics, 80,000 bytes at most",
  "Ends with the channel’s fixed line (the app adds it)",
];

// "https://name.blogspot.com/" as people say it.
const shortAddress = (url: string | null | undefined): string => (url ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");

// The Blog line of a channel's card.
export function blogLine(channel: VideoChannel): string {
  if (channel.blogLaptop) return `Laptop posts · ${shortAddress(BLOG_SITE)}`;
  if (!channel.blogOn) return "Off";
  if (channel.blogSignin === "ended") return "On · sign-in ended";
  if (channel.blogSignin !== "ok") return "On · not connected";
  return channel.blogUrl ? `On · ${shortAddress(channel.blogUrl)}` : "On · no blog chosen";
}

function postState(post: ChannelBlogPost): { text: string; chip: string; tone?: ChipTone } {
  if (post.state === "sent" && post.online) {
    return { text: `Online since ${dayAndTime(post.onlineAt)} · ${post.linkAdded ? "link added to the video" : "link not in the video’s description yet"}`, chip: "Online", tone: "pos" };
  }
  if (post.state === "sent") return { text: `Video ${dayAndTime(post.videoAt)} · post ${dayAndTime(post.onlineAt)}`, chip: "Scheduled", tone: "line" };
  if (post.state === "failed") return { text: `Video uploaded · the text has ${post.points} ${post.points === 1 ? "point" : "points"} to repair`, chip: "Not sent", tone: "warn" };
  if (post.state === "checked") return { text: "Video uploaded · the text passed the check and waits to be sent", chip: "Not sent", tone: "warn" };
  return { text: `Video ${dayAndTime(post.videoAt)} · no post written yet`, chip: "No post" };
}

// The channel's videos on YouTube, each with the state of its blog post.
function BlogPosts({ channelId }: { channelId: string }) {
  const { data, loading, error, reload } = useApi<VideoChannelsView>(ENDPOINTS.videoIdeas.channelBlogPosts, { id: channelId });
  const posts = data?.blogPosts ?? [];
  return (
    <Panel title="Blog posts" hint="from videos">
      {loading && !data ? <StateMessage kind="loading" text="Reading the posts…" />
        : error || !data ? <StateMessage kind="error" text={error || "The posts could not be loaded."} onRetry={reload} />
        : posts.length === 0 ? <StateMessage kind="empty" text="No video of this channel is on YouTube yet. A post is written after a video is uploaded." />
        : (
          <ul className={ai.list}>
            {posts.map((post, index) => {
              const state = postState(post);
              return <li key={`${post.title}-${index}`}><div><b>{post.title}</b><small>{state.text}</small></div><Chip tone={state.tone}>{state.chip}</Chip></li>;
            })}
          </ul>
        )}
    </Panel>
  );
}

// The oldest channel's blog, which the laptop writes: its address, its counts and its newest posts.
function LaptopBlog({ channel }: { channel: VideoChannel }) {
  const { data, loading, error, reload } = useApi<BlogPost[]>(ENDPOINTS.blog.view, {});
  const posts = (data ?? []).filter((post) => (post.channelId ?? channel.id) === channel.id);
  const online = posts.filter((post) => post.online).length;
  const counts = data ? `${online} online${posts.length > online ? ` · ${posts.length - online} scheduled` : ""}` : loading ? "Reading…" : "Not read";
  return (
    <>
      <Panel title="Blog" aside={<Chip>Laptop posts</Chip>}>
        <dl className={styles.facts}>
          <div><dt>Blog</dt><dd>{channel.title} · <a href={`${BLOG_SITE}/`} target="_blank" rel="noopener noreferrer">{shortAddress(BLOG_SITE)}</a></dd></div>
          <div><dt>Posts</dt><dd>{counts}</dd></div>
          <div><dt>Written by</dt><dd>The laptop, as today</dd></div>
        </dl>
        <p className={`${kit.note} ${styles.after}`}>The switch stays off here, because the laptop writes and sends this channel&apos;s posts.</p>
        <p className={styles.actions}><LinkButton href={ROUTES.blog}>Open Blog</LinkButton></p>
      </Panel>
      <Panel title="Blog posts" hint="newest first">
        {loading && !data ? <StateMessage kind="loading" text="Reading the posts…" />
          : error || !data ? <StateMessage kind="error" text={error || "The posts could not be loaded."} onRetry={reload} />
          : posts.length === 0 ? <StateMessage kind="empty" text="No post yet. A post appears here once the laptop has scheduled it." />
          : <PostRows posts={posts.slice(0, LAPTOP_POSTS_SHOWN)} label={`Newest posts of ${channel.title}`} />}
      </Panel>
    </>
  );
}

function Switch({ on, busy, onTurn }: { on: boolean; busy: boolean; onTurn: (on: boolean) => void }) {
  return (
    <div className={`${styles.switch} ${styles.before}`}>
      <span className={kit.label}>Blog post for each video</span>
      <span className={kit.seg} role="group" aria-label="Blog post for each video">
        {[false, true].map((value) => (
          <button key={String(value)} type="button" className={kit.segItem} aria-pressed={on === value} disabled={busy} onClick={() => { if (on !== value) onTurn(value); }}>{value ? "On" : "Off"}</button>
        ))}
      </span>
    </div>
  );
}

interface PanelProps {
  channel: VideoChannel;
  // The channel list is read again after a change, so the panel shows the new state.
  onChanged: () => void;
  onSteps: () => void;
}

// A channel's own blog: the switch, connecting it with Google, choosing the blog, its state and its posts.
export function BlogPanel({ channel, onChanged, onSteps }: PanelProps) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // null = the account's blogs were not asked for yet.
  const [blogs, setBlogs] = useState<ChannelBlog[] | null>(null);
  // The list could not be read: that is not the same as an account without a blog.
  const [refused, setRefused] = useState(false);
  const [picked, setPicked] = useState("");
  const [changing, setChanging] = useState(false);
  const [sure, setSure] = useState(false);
  // Raised by Look again, so Blogger is asked once more.
  const [round, setRound] = useState(0);
  const on = Boolean(channel.blogOn);
  const connected = channel.blogSignin === "ok";
  const choosing = on && connected && (!channel.blogId || changing);

  // The blogs of the connected account are asked of Blogger when one has to be chosen.
  useEffect(() => {
    if (!choosing) return undefined;
    let left = false;
    apiPost<VideoChannelsView>(ENDPOINTS.videoIdeas.channelBlogs, { id: channel.id }).then((result) => {
      if (left) return;
      const answered = result.ok ? result.data?.blogs ?? null : null;
      const list = answered ?? [];
      setRefused(!answered);
      setBlogs(list);
      setPicked((now) => (list.some((one) => one.id === now) ? now : list.find((one) => one.id === channel.blogId)?.id ?? list[0]?.id ?? ""));
      setNote(result.ok ? result.data?.note || "" : result.error || FAILED);
      // The only blog of an account is taken by the server at once; a refusal may have ended the sign-in.
      if (!answered || result.data?.savedId) onChanged();
    });
    return () => {
      left = true;
    };
    // onChanged is the parent's reload: it does not change what is asked, so it is left out on purpose.
  }, [choosing, channel.id, round]);

  async function send(endpoint: string, body: Record<string, unknown>): Promise<VideoChannelsView | null> {
    setBusy(true);
    setNote("");
    setSure(false);
    const result = await apiPost<VideoChannelsView>(endpoint, { id: channel.id, ...body });
    setBusy(false);
    if (!result.ok || !result.data) {
      setNote(result.ok ? FAILED : result.error || FAILED);
      return null;
    }
    setNote(result.data.note || "");
    onChanged();
    return result.data;
  }

  // Connect with Google: the server gives Google's page and the browser goes there; Google sends it back to the app's return page.
  async function connect() {
    setBusy(true);
    setNote("");
    const result = await apiPost<VideoChannelConnect>(ENDPOINTS.videoIdeas.connectChannelBlog, { id: channel.id, redirectUri: `${window.location.origin}${GMAIL_CALLBACK_PATH}` });
    const url = result.ok ? result.data?.url : null;
    if (url && url.startsWith(GOOGLE_SIGNIN_ROOT)) {
      window.location.assign(url);
      return;
    }
    setBusy(false);
    setNote(result.ok ? result.data?.note || "Google's page could not be opened. Try again." : result.error || "Google's page could not be opened. Try again.");
  }

  async function use() {
    const view = await send(ENDPOINTS.videoIdeas.setChannelBlog, { blogId: picked });
    if (view?.savedId) setChanging(false);
    else if (view?.blogs?.length) setBlogs(view.blogs);
  }

  const turn = (value: boolean) => void send(ENDPOINTS.videoIdeas.setChannelBlog, { blogOn: value });
  const said = note ? <p className={`${kit.note} ${styles.after}`} role="status">{note}</p> : null;
  const forget = sure
    ? <><Button look="danger" onClick={() => void send(ENDPOINTS.videoIdeas.forgetChannelBlog, {})} disabled={busy}>Yes, forget it</Button><Button look="quiet" onClick={() => setSure(false)} disabled={busy}>Keep it</Button></>
    : <Button look="danger" onClick={() => setSure(true)} disabled={busy}>Forget sign-in</Button>;
  const forgetNote = sure ? <p className={`${kit.note} ${styles.after}`}>The app deletes its copy of the sign-in and the chosen blog, and switches the posts off. The blog and its posts stay. Google keeps listing the permission until it is removed in the Google account.</p> : null;

  if (channel.blogLaptop) return <LaptopBlog channel={channel} />;

  if (!on) {
    return (
      <Panel title="Blog" aside={<Chip>Off</Chip>}>
        <Switch on={false} busy={busy} onTurn={turn} />
        <p className={kit.note}>No blog post is written or sent for this channel. Videos work as before.</p>
        {channel.blogSignin ? <><p className={`${kit.note} ${styles.after}`}>The app still keeps the blog sign-in{channel.blogUrl ? ` for ${shortAddress(channel.blogUrl)}` : ""}.</p><p className={styles.actions}>{forget}</p>{forgetNote}</> : null}
        {said}
      </Panel>
    );
  }

  if (!channel.blogSignin) {
    return (
      <Panel title="Blog" aside={<Chip tone="warn">Not connected</Chip>}>
        <Switch on busy={busy} onTurn={turn} />
        <p className={kit.note}>The app needs its own permission for the blog, separate from YouTube. Google will ask whether Wealth may manage your Blogger account. Sign in with the Google account that owns the blog; it may be a different account from the one of YouTube.</p>
        <p className={`${kit.note} ${styles.after}`}>That permission covers every blog of the account. The app only adds and schedules posts on the one you choose. No AI key ever gets it.</p>
        <p className={styles.actions}>
          <Button look="primary" onClick={() => void connect()} disabled={busy}>{busy ? "Opening Google…" : "Connect blog with Google"}</Button>
        </p>
        <p className={`${kit.note} ${styles.after}`}>You go to Google and come back to the app. Changes on this page that are not saved yet are lost, so save them first.</p>
        {said}
      </Panel>
    );
  }

  if (!connected) {
    return (
      <Panel title="Blog" aside={<Chip tone="warn">Sign-in ended</Chip>}>
        <Switch on busy={busy} onTurn={turn} />
        <p className={styles.warn}>Google no longer accepts the blog sign-in, or this server can no longer read it. No post is sent until the blog is connected again. Videos upload as before.</p>
        <p className={styles.actions}>
          <Button look="primary" onClick={() => void connect()} disabled={busy}>{busy ? "Opening Google…" : "Connect again"}</Button>
          {forget}
        </p>
        {forgetNote}
        {said}
      </Panel>
    );
  }

  if (choosing) {
    const none = blogs !== null && blogs.length === 0 && !refused;
    return (
      <Panel title="Blog" aside={<Chip tone={none ? "warn" : "line"}>{none ? "No blog" : "Choose a blog"}</Chip>}>
        <Switch on busy={busy} onTurn={turn} />
        {blogs === null ? <StateMessage kind="loading" text="Asking Blogger for the blogs of this account…" /> : refused ? (
          <p className={styles.warn}>The blogs of this account could not be read just now.</p>
        ) : none ? (
          <p className={kit.note}>This Google account shows no blog, and Google does not let an app create one. Make it once on Blogger with this account, then look again. Until then videos upload as before, without a post.</p>
        ) : (
          <div className={`${styles.form} ${styles.one}`}>
            <label className={styles.field}>
              <span className={kit.label}>Posts of this channel go to</span>
              <select className={kit.input} value={picked} onChange={(event) => setPicked(event.target.value)} disabled={busy}>
                {blogs.map((blog) => <option key={blog.id} value={blog.id}>{blog.name} · {shortAddress(blog.url)}</option>)}
              </select>
              <small>These are the blogs of the account you signed in with. Two channels may use the same blog.</small>
            </label>
          </div>
        )}
        <p className={styles.actions}>
          {blogs !== null && blogs.length > 0 ? <Button look="primary" onClick={() => void use()} disabled={busy || !picked}>{busy ? "Saving…" : "Use this blog"}</Button> : null}
          {none || (refused && blogs !== null) ? <Button look="primary" onClick={() => { setBlogs(null); setRound((now) => now + 1); }} disabled={busy}>Look again</Button> : null}
          <Button onClick={() => void connect()} disabled={busy}>Use another account</Button>
          {changing && channel.blogId ? <Button look="quiet" onClick={() => setChanging(false)} disabled={busy}>Keep {shortAddress(channel.blogUrl)}</Button> : null}
        </p>
        {said}
      </Panel>
    );
  }

  return (
    <>
      <Panel title="Blog" aside={<Chip tone="pos">On</Chip>}>
        <Switch on busy={busy} onTurn={turn} />
        <dl className={styles.facts}>
          <div><dt>Blog</dt><dd>{channel.blogName} · <a href={channel.blogUrl ?? "#"} target="_blank" rel="noopener noreferrer">{shortAddress(channel.blogUrl)}</a></dd></div>
          <div><dt>Connected on</dt><dd>{dayAndTime(channel.blogSigninAt)}</dd></div>
          <div><dt>Last checked</dt><dd>{dayAndTime(channel.blogCheckedAt) || "Not yet"}</dd></div>
          <div><dt>Page views</dt><dd>Counted once a day, shown on Video ideas</dd></div>
          <div><dt>A post goes online</dt><dd>15 minutes after its video is public</dd></div>
          <div><dt>The video&apos;s description</dt><dd>Gets the post&apos;s link</dd></div>
        </dl>
        <p className={`${kit.note} ${styles.after}`}>The sign-in is kept encrypted on the server and is never shown or given to an AI key. The app itself sends each post, after its own check of the text.</p>
        <p className={styles.actions}>
          <Button onClick={onSteps} disabled={busy}>How a post goes out</Button>
          <Button onClick={() => void send(ENDPOINTS.videoIdeas.checkChannelBlog, {})} disabled={busy}>{busy ? "Asking Google…" : "Check now"}</Button>
          <Button onClick={() => { setNote(""); setBlogs(null); setChanging(true); }} disabled={busy}>Change blog</Button>
          {forget}
        </p>
        {forgetNote}
        {said}
      </Panel>
      <BlogPosts channelId={channel.id} />
    </>
  );
}

// What happens for each video when the blog is on, what the owner does once, and what the app checks.
export function BlogSteps({ onBack }: { onBack: () => void }) {
  return (
    <Stack>
      <PageHead title="How a post goes out" sub="The same order as the video: check first, then send.">
        <Button onClick={onBack}>Back</Button>
      </PageHead>
      <VideoParts on="channels" />
      <Panel title="For each video, when the blog is on">
        <ol className={ai.list}>
          <li><div><b>1. The video is uploaded</b><small>As today: Private, with its public time.</small></div></li>
          <li><div><b>2. The AI writes the post and has it checked</b><small>The app answers pass, or the points to repair.</small></div></li>
          <li><div><b>3. The app sends it to Blogger</b><small>Timed 15 minutes after the video. The app holds the sign-in, not the AI.</small></div></li>
          <li><div><b>4. The link goes into the video&apos;s description</b><small>And the post shows in this channel&apos;s list and under More, Blog.</small></div></li>
        </ol>
      </Panel>
      <Panel title="You do once" hint="for a new blog">
        <ul className={ai.ticks}>
          <li>Make the blog on Blogger: Google does not let an app create one</li>
          <li>Connect it here, with the Google account that owns it</li>
          <li>Paste the theme once, so the blog has its look</li>
        </ul>
      </Panel>
      <div className={styles.grid}>
        <Panel title="The app checks" hint="every post">
          <ul className={ai.ticks}>{POST_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </Panel>
        <Panel title="Not possible" hint="Google has no way in for an app">
          <ul className={ai.ticks} data-no="true">
            <li>Creating a new blog</li>
            <li>Setting a post&apos;s search description</li>
            <li>Asking Google Search to index the post</li>
          </ul>
        </Panel>
      </div>
    </Stack>
  );
}
