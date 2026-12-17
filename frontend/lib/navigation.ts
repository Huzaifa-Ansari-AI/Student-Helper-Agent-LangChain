export type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", shortLabel: "Home" },
  { href: "/chat", label: "Chat", shortLabel: "Chat" },
  { href: "/planner", label: "Study Planner", shortLabel: "Plan" },
  { href: "/schedule", label: "Schedule", shortLabel: "Sched" },
  { href: "/glossary", label: "Glossary", shortLabel: "Gloss" },
  { href: "/settings", label: "Settings", shortLabel: "Settings" },
];
