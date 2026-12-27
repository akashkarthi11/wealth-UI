"use client";

import { useEffect, useRef } from "react";

import { BLOG_SITE } from "@/lib/constants";
import styles from "./OpenFrame.module.css";

// The frame of a public page. On its own: the blog's name on top and the title. Inside a page of the blog (embed): only the tool, as the blog has both already.
export default function OpenFrame({ title, embed, children }: { title: string; embed: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // Inside the blog: tell the blog's page how tall this is, so there is one scroll bar only.
  useEffect(() => {
    const el = box.current;
    if (!embed || !el || window.parent === window) return;
    const watch = new ResizeObserver(() => window.parent.postMessage({ toolHeight: el.offsetHeight }, BLOG_SITE));
    watch.observe(el);
    return () => watch.disconnect();
  }, [embed]);

  return (
    <div ref={box} className={embed ? styles.embed : styles.page}>
      {embed ? null : (
        <header className={styles.bar}>
          <a href={BLOG_SITE}>
            <span aria-hidden="true">₹</span>Rupee Basics
          </a>
        </header>
      )}
      <main className={styles.main}>
        {embed ? null : <h1>{title}</h1>}
        {children}
      </main>
    </div>
  );
}
