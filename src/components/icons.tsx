import type { ReactNode } from "react";

// Small outline icons, one place. Decorative: the label next to each one carries the meaning.
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

// Bars over a baseline: the stored price history of each stock.
export const HistoryIcon = () => (
  <Svg>
    <path d="M4 20V10" />
    <path d="M10 20V4" />
    <path d="M16 20v-7" />
    <path d="M22 20H2" />
  </Svg>
);

// Sparkles: the AI debate of the Stock Advisor.
export const AdvisorIcon = () => (
  <Svg>
    <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
  </Svg>
);

// The Stock Advisor verdict on a holding: an arrow up (BUY), an arrow down (SELL) or two bars (HOLD) in a circle.
export const AdviceIcon = ({ decision }: { decision: "BUY" | "SELL" | "HOLD" }) => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    {decision === "BUY" ? <path d="M12 16V8m0 0-3.5 3.5M12 8l3.5 3.5" /> : null}
    {decision === "SELL" ? <path d="M12 8v8m0 0-3.5-3.5M12 16l3.5-3.5" /> : null}
    {decision === "HOLD" ? <path d="M9.5 9.5v5M14.5 9.5v5" /> : null}
  </Svg>
);

export const MailIcon = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 8 8 6 8-6" />
  </Svg>
);

export const LockIcon = () => (
  <Svg>
    <rect x="4" y="10" width="16" height="10" rx="3" />
    <path d="M8 10V8a4 4 0 0 1 8 0v2" />
  </Svg>
);

export const EyeIcon = () => (
  <Svg>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const EyeOffIcon = () => (
  <Svg>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.700 9.700 0 0 0 4-.9" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </Svg>
);

export const AlertIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v5M12 16.5v.1" />
  </Svg>
);

export const PulseIcon = () => (
  <Svg>
    <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
  </Svg>
);

export const UserIcon = () => (
  <Svg>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0 1 16 0" />
  </Svg>
);

export const UnplugIcon = () => (
  <Svg>
    <path d="m19 5-3 3m-8 8-3 3" />
    <path d="M9 7 7 9a4 4 0 0 0 0 5.7l2.3 2.3a4 4 0 0 0 5.7 0l2-2" />
    <path d="m15 17 2-2a4 4 0 0 0 0-5.7L14.7 7a4 4 0 0 0-5.7 0" />
  </Svg>
);

export const PhoneIcon = () => (
  <Svg>
    <rect x="7" y="3" width="10" height="18" rx="2.5" />
    <path d="M11 18h2" />
  </Svg>
);

export const DownloadIcon = () => (
  <Svg>
    <path d="M12 4v11" />
    <path d="m7 11 5 5 5-5" />
    <path d="M5 20h14" />
  </Svg>
);

export const LinkIcon = () => (
  <Svg>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </Svg>
);

export const HomeIcon = () => (
  <Svg>
    <path d="M4 11 12 4l8 7" />
    <path d="M6 10v9h12v-9" />
    <path d="M10 19v-5h4v5" />
  </Svg>
);

export const BankIcon = () => (
  <Svg>
    <path d="M3 9 12 4l9 5" />
    <path d="M5 9v8M10 9v8M14 9v8M19 9v8" />
    <path d="M3 20h18" />
  </Svg>
);

export const TrendIcon = () => (
  <Svg>
    <path d="m3 17 6-6 4 4 7-8" />
    <path d="M15 7h5v5" />
  </Svg>
);

export const DocumentIcon = () => (
  <Svg>
    <path d="M7 3h7l5 5v13H7z" />
    <path d="M14 3v5h5" />
    <path d="M10 13h6M10 17h6" />
  </Svg>
);

export const BriefcaseIcon = () => (
  <Svg>
    <path d="M4 8h16v11H4z" />
    <path d="M9 8V5h6v3" />
    <path d="M4 13h16" />
  </Svg>
);

export const GearIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
  </Svg>
);

export const ShieldIcon = () => (
  <Svg>
    <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
);

export const UsersIcon = () => (
  <Svg>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 5a3.5 3.5 0 0 1 0 7M18 14.5A6.5 6.5 0 0 1 21.5 20" />
  </Svg>
);

export const KeyIcon = () => (
  <Svg>
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 9-9M16 7l3 3" />
  </Svg>
);

export const ServerIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="6" rx="2" />
    <rect x="3" y="14" width="18" height="6" rx="2" />
    <path d="M7 7h.01M7 17h.01" />
  </Svg>
);

export const RefreshIcon = () => (
  <Svg>
    <path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4" />
    <path d="M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4" />
  </Svg>
);

export const PlusIcon = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

const PercentIcon = () => (
  <Svg>
    <path d="M19 5 5 19" />
    <circle cx="7" cy="7" r="2.5" />
    <circle cx="17" cy="17" r="2.5" />
  </Svg>
);

const StarIcon = () => (
  <Svg>
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
  </Svg>
);

const TagIcon = () => (
  <Svg>
    <path d="M3 12V4h8l10 10-8 8z" />
    <circle cx="7.5" cy="8.5" r="1.2" />
  </Svg>
);

const SwapIcon = () => (
  <Svg>
    <path d="M4 8h14l-3-3M20 16H6l3 3" />
  </Svg>
);

export const BellIcon = () => (
  <Svg>
    <path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z" />
    <path d="M10 21h4" />
  </Svg>
);

const CalendarIcon = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Svg>
);

const UploadIcon = () => (
  <Svg>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v4h16v-4" />
  </Svg>
);

const BarsIcon = () => (
  <Svg>
    <path d="M5 20V12M12 20V5M19 20V9" />
  </Svg>
);

export const PlayIcon = () => (
  <Svg>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m10.5 9.5 4 2.5-4 2.5z" />
  </Svg>
);

// A screen with two viewers under it: watching together.
const WatchTogetherIcon = () => (
  <Svg>
    <rect x="3" y="3.5" width="18" height="11" rx="2.5" />
    <path d="m10.8 7 3.2 2-3.2 2z" />
    <circle cx="8" cy="19" r="1.6" />
    <circle cx="16" cy="19" r="1.6" />
  </Svg>
);

const DotIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

// The icon of a menu entry, by its key in the wealth_menus table. A key without an icon gets a neutral dot, so a new menu row never breaks the sidebar.
const MENU_ICONS: Record<string, () => ReactNode> = {
  overview: HomeIcon,
  banks: BankIcon,
  investments: TrendIcon,
  interest: PercentIcon,
  "bank-rates": PercentIcon,
  "vda-report": DocumentIcon,
  rewards: StarIcon,
  tax: DocumentIcon,
  jobs: BriefcaseIcon,
  lending: UsersIcon,
  offers: TagIcon,
  transactions: SwapIcon,
  alerts: BellIcon,
  subscriptions: CalendarIcon,
  upload: UploadIcon,
  "stock-advisor": BarsIcon,
  "ai-discover": AdvisorIcon,
  "ai-discover-2": AdvisorIcon,
  "ai-life": AdvisorIcon,
  records: DocumentIcon,
  settings: GearIcon,
  "settings-menus": ShieldIcon,
  "data-quality": ShieldIcon,
  "statement-history": DocumentIcon,
  "connection-health": PulseIcon,
  "settings-users": UsersIcon,
  "settings-password": KeyIcon,
  "settings-connections": LinkIcon,
  "my-connections": LinkIcon,
  "settings-environment": ServerIcon,
  "order-blocks": BarsIcon,
  movies: PlayIcon,
  "party-watch": WatchTogetherIcon,
  "video-ideas": PlayIcon,
  blog: DocumentIcon,
};

export function MenuIcon({ menuKey }: { menuKey: string }) {
  const Icon = MENU_ICONS[menuKey] ?? DotIcon;
  return <Icon />;
}

export const SearchIcon = () => (
  <Svg>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Svg>
);

const GridIcon = () => (
  <Svg>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </Svg>
);

const TargetIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </Svg>
);

// The icon of a place (a menu group of wealth_menus) by its name. A name without one takes the icon of the place's first menu, so a new group never breaks the menu.
const PLACE_ICONS: Record<string, () => ReactNode> = { Plan: TargetIcon, More: GridIcon };

export function PlaceIcon({ name, firstKey }: { name: string; firstKey: string }) {
  const Icon = PLACE_ICONS[name];
  return Icon ? <Icon /> : <MenuIcon menuKey={firstKey} />;
}

export const MoreIcon = () => (
  <Svg>
    <circle cx="5" cy="12" r="1.2" />
    <circle cx="12" cy="12" r="1.2" />
    <circle cx="19" cy="12" r="1.2" />
  </Svg>
);

export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const ChevronIcon = () => (
  <Svg>
    <path d="m9 6 6 6-6 6" />
  </Svg>
);
