"use client";

import { ENDPOINTS, ROUTES } from "@/lib/constants";
import { formatStamp } from "@/lib/format";
import type { BlogPost } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import styles from "./Blog.module.css";
import PageHead from "./PageHead";
import Panel from "./Panel";
import RowList from "./RowList";
import Stack from "./Stack";
import StateMessage from "./StateMessage";

// The posts as rows; each opens inside the app.
export function PostRows({ posts, label }: { posts: BlogPost[]; label: string }) {
  return (
    <RowList
      label={label}
      wrap
      rows={posts.map((post) => ({
        key: post.slug,
        href: `${ROUTES.blog}/${post.slug}`,
        title: post.title,
        sub: `${post.online ? "Online since" : "Goes online"} ${formatStamp(post.onlineAt)}${post.labels[0] ? ` · ${post.labels[0]}` : ""}`,
      }))}
    />
  );
}

// The Rupee Basics blog inside the app: what is online, and what goes online next.
export default function Blog() {
  const { data, loading, error, reload } = useApi<BlogPost[]>(ENDPOINTS.blog.view, {});

  if (loading) return <StateMessage kind="loading" text="Loading the blog" />;
  if (error || !data) return <StateMessage kind="error" text={error || "The blog could not be loaded."} onRetry={reload} />;

  const online = data.filter((post) => post.online);
  // The server lists the newest first; the next one to go online belongs on top here.
  const scheduled = data.filter((post) => !post.online).reverse();
  const sub = data.length === 0 ? "Rupee Basics" : `${online.length} online, ${scheduled.length} scheduled.${scheduled[0] ? ` Next: ${formatStamp(scheduled[0].onlineAt)}.` : ""}`;

  return (
    <Stack>
      <PageHead title="Blog" sub={sub} />
      {data.length === 0 ? <StateMessage kind="empty" text="No posts yet. A post appears here once it is scheduled." /> : (
        <div className={styles.lists} data-two={online.length > 0 && scheduled.length > 0}>
          {online.length > 0 ? <Panel title="Online" hint="Newest first"><PostRows posts={online} label="Posts online" /></Panel> : null}
          {scheduled.length > 0 ? <Panel title="Scheduled" hint="Not public until their time"><PostRows posts={scheduled} label="Scheduled posts" /></Panel> : null}
        </div>
      )}
    </Stack>
  );
}
