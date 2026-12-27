"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ENDPOINTS, MENU, ROUTES } from "@/lib/constants";
import { formatDay, setDateStyle } from "@/lib/format";
import type { NavMenu, User, WorkflowItem } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useBackClose } from "@/lib/useBackClose";

import styles from "./AppShell.module.css";
import { ChevronIcon, CloseIcon, MenuIcon, MoreIcon, PlaceIcon, SearchIcon } from "./icons";
import JumpTo from "./JumpTo";
import NotificationBell from "./NotificationBell";
import PrivacyProvider from "./PrivacyProvider";
import PrivacyToggle from "./PrivacyToggle";
import ProfileMenu from "./ProfileMenu";
import SideWorth from "./SideWorth";
import SignOutButton from "./SignOutButton";

// The phone bar holds this many places; with more, its last slot is More and the rest sit in the sheet.
const BAR_PLACES = 5;

const APP_NAME = "Portfolio";
const INDIA = "Asia/Kolkata";

// A place is one menu group of wealth_menus: its menus are the screens shown as tabs.
interface Place {
  name: string;
  items: NavMenu[];
}

// The hour and the day in India, so the server and the browser say the same.
const greeting = (): string => {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: INDIA, hour: "numeric", hour12: false }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};
const today = (): string => {
  const now = new Date();
  return `${new Intl.DateTimeFormat("en-GB", { timeZone: INDIA, weekday: "long" }).format(now)}, ${formatDay(now.toLocaleDateString("en-CA", { timeZone: INDIA }))}`;
};

// How many bank lines wait for review: the badge of the To review menu and of the place that holds it.
function ReviewCount() {
  const { data } = useApi<WorkflowItem[]>(ENDPOINTS.transactions.workflowList);
  const count = data?.length ?? 0;
  return count > 0 ? <em className={styles.badge} aria-label={`${count} to review`}>{count > 99 ? "99+" : count}</em> : null;
}

const holdsReview = (items: NavMenu[]) => items.some((item) => item.key === MENU.dataQuality);

// The frame of every signed-in screen. A wide screen: the places in a side menu, the screens of the open place as tabs in the top bar.
// A phone: a top bar, the same tabs as a row under it, and the places in a bar at the bottom (More when they do not fit). A menu's sub-menu is a second row.
export default function AppShell({ user, nav, children }: { user: User; nav: NavMenu[]; children: ReactNode }) {
  // The user's date format applies to every date the screens show.
  setDateStyle(user.dateFormat);
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const isHere = (route: string) => pathname === route || pathname.startsWith(`${route}/`);
  const places: Place[] = Array.from(new Set(nav.map((item) => item.group))).map((name) => ({ name, items: nav.filter((item) => item.group === name) }));
  const here = nav.find((item) => isHere(item.route));
  const herePlace = places.find((place) => place.items.some((item) => item === here));
  const open = here && here.children.length > 0 ? here : undefined;
  // One screen in the place: its name is the title and there is nothing to switch between.
  const tabs = herePlace && herePlace.items.length > 1 ? herePlace.items : [];
  const title = tabs.length > 0 ? herePlace?.name : here?.label;
  const screens = nav.reduce((sum, item) => sum + 1 + item.children.length, 0);

  // 0 or 1 place: no bar. Up to BAR_PLACES: all in the bar. More: a More slot and the sheet.
  const showBar = places.length > 1;
  const showMore = places.length > BAR_PLACES;
  const barPlaces = showMore ? places.slice(0, BAR_PLACES - 1) : places;
  const morePlaces = showMore ? places.slice(BAR_PLACES - 1) : [];
  const moreActive = moreOpen || morePlaces.some((place) => place === herePlace);
  const moreButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const tabRow = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);
  useBackClose(moreOpen, () => setMoreOpen(false));
  // A link in the sheet first steps back off the sheet's own history entry, so Back from the next page does not land on a copy of this one.
  const goFromSheet = (event: React.MouseEvent) => {
    const link = (event.target as HTMLElement).closest("a[href]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || (window.history.state as { wealthBack?: string } | null)?.wealthBack === undefined) return;
    event.preventDefault();
    const href = link.getAttribute("href") ?? "";
    let done = false;
    const go = () => {
      if (!done) {
        done = true;
        router.push(href);
      }
    };
    window.addEventListener("popstate", go, { once: true });
    setTimeout(go, 400);
    window.history.back();
  };

  // Submenus stay folded under their menu; the menu you are in starts open.
  const [expanded, setExpanded] = useState<string[]>([]);
  const openKey = open?.key;
  useEffect(() => {
    if (moreOpen) setExpanded(openKey ? [openKey] : []);
  }, [moreOpen, openKey]);
  useEffect(() => {
    setMoreOpen(false);
    setJumpOpen(false);
    // A long row of tabs keeps the open one in view.
    tabRow.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);
  // Ctrl K (or Cmd K) opens Search or jump from anywhere.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setJumpOpen(true);
      }
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    if (!moreOpen) {
      // Closing hands focus back to the More button.
      if (wasOpen.current) moreButton.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    sheet.current?.focus();
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        return;
      }
      if (event.key !== "Tab" || !sheet.current) return;
      // Keep Tab inside the dialog.
      const found = sheet.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
      if (found.length === 0) return;
      const first = found[0];
      const last = found[found.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === sheet.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, [moreOpen]);

  // A place opens on its first screen.
  const placeLink = (place: Place, className: string, activeClass: string) => {
    const active = place === herePlace;
    return (
      <Link key={place.name} href={place.items[0].route} className={`${className} ${active ? activeClass : ""}`} aria-current={active ? "true" : undefined}>
        <span className={styles.icon}><PlaceIcon name={place.name} firstKey={place.items[0].key} /></span>
        <span className={styles.label}>{place.name}</span>
        {holdsReview(place.items) ? <ReviewCount /> : null}
      </Link>
    );
  };
  const tabLink = (item: NavMenu, className: string, activeClass: string, exact = false) => {
    const active = exact ? pathname === item.route : isHere(item.route);
    return (
      <Link key={item.route} href={item.route} className={`${className} ${active ? activeClass : ""}`} aria-current={active ? "page" : undefined}>
        {item.label}
        {item.key === MENU.dataQuality ? <ReviewCount /> : null}
      </Link>
    );
  };

  return (
    <PrivacyProvider>
    <div className={styles.shell}>
      <aside className={styles.side}>
        <Link href={nav[0]?.route ?? ROUTES.overview} className={styles.brand}>
          <span className={styles.mark} aria-hidden="true"><i /><i /><i /></span>
          {APP_NAME}
        </Link>
        {screens > 1 ? (
          <button type="button" className={styles.find} onClick={() => setJumpOpen(true)} aria-haspopup="dialog">
            <SearchIcon />
            <span>Search or jump</span>
            <kbd>Ctrl K</kbd>
          </button>
        ) : null}
        <nav className={styles.places} aria-label="Main">
          {places.map((place) => placeLink(place, styles.place, styles.placeOn))}
        </nav>
        {nav.some((item) => item.key === MENU.overview) ? <div className={styles.worth}><SideWorth /></div> : null}
      </aside>
      <div className={styles.col}>
        <header className={styles.top} data-tabs={tabs.length > 0}>
          <div className={styles.title}>
            {pathname === ROUTES.overview ? (
              <p className={styles.hello}>
                <b suppressHydrationWarning>{greeting()}, {user.displayName || user.email.split("@")[0]}</b>
                <small suppressHydrationWarning>{today()}</small>
              </p>
            ) : (
              <p className={styles.name}>{title ?? APP_NAME}</p>
            )}
          </div>
          {tabs.length > 0 ? (
            <nav ref={tabRow} className={styles.tabs} aria-label={`${herePlace?.name ?? "Place"} screens`}>
              {tabs.map((item) => tabLink(item, styles.tab, styles.tabOn))}
            </nav>
          ) : null}
          <div className={styles.tools}>
            <PrivacyToggle />
            <NotificationBell />
            <ProfileMenu user={user} />
          </div>
        </header>
        {open ? (
          <nav className={styles.subTabs} aria-label={`${open.label} sub-menu`}>
            {[open, ...open.children].map((item) => tabLink(item, styles.subTab, styles.subTabOn, true))}
          </nav>
        ) : null}
        <main className={`${styles.content} ${showBar ? "" : styles.noBar}`}>{children}</main>
        {showBar ? (
          <nav className={styles.bar} aria-label="Main">
            {barPlaces.map((place) => placeLink(place, styles.barLink, styles.barOn))}
            {showMore ? (
              <button
                ref={moreButton}
                type="button"
                className={`${styles.barLink} ${moreActive ? styles.barOn : ""}`}
                onClick={() => setMoreOpen((now) => !now)}
                aria-expanded={moreOpen}
                aria-haspopup="dialog"
                aria-controls="more-sheet"
              >
                <span className={styles.icon}><MoreIcon /></span>
                <span className={styles.label}>More</span>
                {morePlaces.some((place) => holdsReview(place.items)) ? <ReviewCount /> : null}
              </button>
            ) : null}
          </nav>
        ) : null}
        {showMore && moreOpen ? (
          <div className={styles.sheetWrap}>
            <button type="button" className={styles.backdrop} onClick={() => setMoreOpen(false)} aria-label="Close menu" tabIndex={-1} />
            <section ref={sheet} id="more-sheet" className={styles.sheet} role="dialog" aria-modal="true" aria-label="More places" tabIndex={-1} onClick={goFromSheet}>
              <div className={styles.sheetHead}>
                <h2 className={styles.sheetTitle}>More</h2>
                <button type="button" className={styles.close} onClick={() => setMoreOpen(false)} aria-label="Close menu"><CloseIcon /></button>
              </div>
              {morePlaces.map((place) => (
                <div key={place.name} className={styles.sheetGroup}>
                  <h3 className={styles.groupName}>{place.name}</h3>
                  <div className={styles.moreList}>
                    {place.items.map((item) =>
                      item.children.length === 0 ? (
                        <Link key={item.route} href={item.route} className={styles.moreLink} aria-current={pathname === item.route ? "page" : undefined}>
                          <span className={styles.moreIcon}><MenuIcon menuKey={item.key} /></span>
                          <span className={styles.moreLabel}>{item.label}</span>
                          {item.key === MENU.dataQuality ? <ReviewCount /> : null}
                          <span className={styles.arrow}><ChevronIcon /></span>
                        </Link>
                      ) : (
                        <div key={item.route} className={styles.moreParent}>
                          <div className={styles.moreParentRow}>
                            <Link href={item.route} className={`${styles.moreLink} ${styles.moreParentLink}`} aria-current={pathname === item.route ? "page" : undefined}>
                              <span className={styles.moreIcon}><MenuIcon menuKey={item.key} /></span>
                              <span className={styles.moreLabel}>{item.label}</span>
                            </Link>
                            <button
                              type="button"
                              className={styles.moreFold}
                              onClick={() => setExpanded((now) => (now.includes(item.key) ? now.filter((key) => key !== item.key) : [...now, item.key]))}
                              aria-expanded={expanded.includes(item.key)}
                              aria-controls={`sub-${item.key}`}
                              aria-label={`${expanded.includes(item.key) ? "Hide" : "Show"} the ${item.label} sub-menu`}
                            >
                              <span className={`${styles.arrow} ${expanded.includes(item.key) ? styles.arrowOpen : ""}`}><ChevronIcon /></span>
                            </button>
                          </div>
                          {expanded.includes(item.key) ? (
                            <div id={`sub-${item.key}`}>
                              {item.children.map((child) => (
                                <Link key={child.route} href={child.route} className={`${styles.moreLink} ${styles.moreSub}`} aria-current={pathname === child.route ? "page" : undefined}>
                                  <span className={styles.moreIcon}><MenuIcon menuKey={child.key} /></span>
                                  <span className={styles.moreLabel}>{child.label}</span>
                                  <span className={styles.arrow}><ChevronIcon /></span>
                                </Link>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ),
                    )}
                  </div>
                </div>
              ))}
              <div className={styles.sheetGroup}>
                <h3 className={styles.groupName}>Account</h3>
                <div className={styles.account}>
                  <span className={styles.accountText}><b>{user.displayName || user.email.split("@")[0]}</b><small>{user.email} · {user.role}</small></span>
                  <SignOutButton />
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </div>
      {jumpOpen ? <JumpTo nav={nav} onClose={() => setJumpOpen(false)} /> : null}
    </div>
    </PrivacyProvider>
  );
}
