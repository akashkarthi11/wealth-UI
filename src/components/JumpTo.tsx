"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import type { NavMenu } from "@/lib/types";

import { MenuIcon, SearchIcon } from "./icons";
import styles from "./JumpTo.module.css";

interface Target {
  key: string;
  label: string;
  route: string;
  // Where it sits: the place of a menu, the menu of a sub-menu.
  where: string;
}

const targetsOf = (nav: NavMenu[]): Target[] =>
  nav.flatMap((menu) => [
    { key: menu.key, label: menu.label, route: menu.route, where: menu.group },
    ...menu.children.map((child) => ({ key: child.key, label: child.label, route: child.route, where: menu.label })),
  ]);

// Search or jump (Ctrl K): every screen of the user's menu in one list. Type part of a name, pick with the arrows, Enter opens it; Escape or a click outside closes.
export default function JumpTo({ nav, onClose }: { nav: NavMenu[]; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const all = useMemo(() => targetsOf(nav), [nav]);
  const words = text.trim().toLowerCase();
  const found = words ? all.filter((target) => `${target.label} ${target.where}`.toLowerCase().includes(words)) : all;
  const picked = Math.min(at, Math.max(found.length - 1, 0));

  // Focus goes to the box and returns to where it was on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    list.current?.children[picked]?.scrollIntoView({ block: "nearest" });
  }, [picked]);

  const go = (target: Target | undefined) => {
    if (!target) return;
    onClose();
    router.push(target.route);
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setAt(Math.min(picked + 1, found.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setAt(Math.max(picked - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(found[picked]);
    } else if (event.key === "Tab") {
      // The box is the only stop, so Tab stays in the dialog.
      event.preventDefault();
    }
  };

  return (
    <div className={styles.wrap} onKeyDown={keys}>
      <button type="button" className={styles.backdrop} onClick={onClose} aria-label="Close search" tabIndex={-1} />
      <div className={styles.box} role="dialog" aria-modal="true" aria-label="Search or jump">
        <label className={styles.field}>
          <SearchIcon />
          <input
            ref={input}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setAt(0);
            }}
            placeholder="Go to a screen"
            role="combobox"
            aria-label="Go to a screen"
            aria-expanded={found.length > 0}
            aria-controls="jump-list"
            aria-activedescendant={found[picked] ? `jump-${found[picked].key}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>Esc</kbd>
        </label>
        {found.length > 0 ? (
          <ul ref={list} id="jump-list" className={styles.list} role="listbox" aria-label="Screens">
            {found.map((target, index) => (
              <li key={target.key} id={`jump-${target.key}`} role="option" aria-selected={index === picked} className={`${styles.item} ${index === picked ? styles.itemOn : ""}`} onMouseMove={() => setAt(index)} onClick={() => go(target)}>
                <span className={styles.icon}><MenuIcon menuKey={target.key} /></span>
                <b>{target.label}</b>
                <small>{target.where}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.none} role="status">No screen matches “{text.trim()}”.</p>
        )}
      </div>
    </div>
  );
}
