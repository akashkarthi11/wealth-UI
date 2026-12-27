import Link from "next/link";

import { MENU } from "@/lib/constants";
import type { NavMenu } from "@/lib/types";

import StateMessage from "./StateMessage";
import PageHead from "./PageHead";
import styles from "./SettingsLanding.module.css";

interface Entry {
  key: string;
  note: string;
}

const GROUPS: { title: string; entries: Entry[] }[] = [
  {
    title: "People and access",
    entries: [
      { key: MENU.settingsUsers, note: "See every user and choose the role each one has." },
      { key: MENU.settingsPassword, note: "Set a new password for an account and sign it out everywhere." },
      { key: MENU.settingsMenus, note: "Choose which menus each role can open." },
    ],
  },
  {
    title: "System",
    entries: [
      { key: MENU.connectionHealth, note: "See whether each service and part of the system is working." },
      { key: MENU.settingsApiUsage, note: "See how often our APIs, outside services and jobs were used." },
      { key: MENU.settingsClaudeWork, note: "See the work given to Claude agents, what is done and which agents are working." },
      { key: MENU.settingsJvm, note: "See how much memory the BSS Java process holds and which part uses it." },
    ],
  },
  {
    title: "Configuration",
    entries: [
      { key: MENU.settingsEnvironment, note: "Change where each part of the app finds the next one, and job settings." },
      { key: MENU.settingsSmsSenders, note: "Manage the SMS sender names read as bank messages." },
    ],
  },
];

const flatten = (nav: NavMenu[]): NavMenu[] => nav.flatMap((menu) => [menu, ...flatten(menu.children)]);

// The Settings home: one card per screen the signed-in role may open, each with a one-line description. Names and routes come from the menu table.
export default function SettingsLanding({ nav }: { nav: NavMenu[] }) {
  const byKey = new Map(flatten(nav).map((menu) => [menu.key, menu]));
  const groups = GROUPS.map((group) => ({ title: group.title, items: group.entries.flatMap((entry) => (byKey.has(entry.key) ? [{ menu: byKey.get(entry.key) as NavMenu, note: entry.note }] : [])) })).filter((group) => group.items.length > 0);
  if (groups.length === 0) return <StateMessage kind="empty" text="No settings are open to your role." />;
  return (
    <div className={styles.page}>
      <PageHead title="Settings" sub="Users and menus, the shared services, and the jobs that run in the background." />
      {groups.map((group) => (
        <section key={group.title} className={styles.group} aria-labelledby={`settings-${group.title.replace(/\s+/g, "-").toLowerCase()}`}>
          <h2 id={`settings-${group.title.replace(/\s+/g, "-").toLowerCase()}`} className={styles.title}>{group.title}</h2>
          <ul className={styles.grid}>
            {group.items.map(({ menu, note }) => (
              <li key={menu.key}>
                <Link href={menu.route} className={styles.card}>
                  <b>{menu.label}</b>
                  <span>{note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
