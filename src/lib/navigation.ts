export type NavItem = {
  label: string;
  href: string;
  group: "Workspace" | "Tools" | "Manage";
  keywords?: string[];
};

export const navItems: NavItem[] = [
  { label: "Home", href: "/home", group: "Workspace", keywords: ["overview", "today"] },
  { label: "Dashboard", href: "/dashboard", group: "Workspace", keywords: ["analytics", "stats", "streak", "charts"] },
  { label: "Study Sessions", href: "/sessions", group: "Workspace", keywords: ["solo", "group", "focus", "timer", "beast"] },
  { label: "Study Plans", href: "/study-plans", group: "Workspace", keywords: ["tasks", "todo", "reminders"] },
  { label: "Friends", href: "/friends", group: "Workspace", keywords: ["social", "requests", "motivation"] },
  { label: "File Converter", href: "/converter", group: "Tools", keywords: ["pdf", "mp4", "mp3", "jpg", "zip"] },
  { label: "NoteX Bot", href: "/notex", group: "Tools", keywords: ["ai", "summary", "flashcards", "mcq", "mindmap"] },
  { label: "Classroom", href: "/classroom", group: "Tools", keywords: ["learn", "lessons"] },
  { label: "Blocker", href: "/blocker", group: "Tools", keywords: ["extension", "sites", "beast"] },
  { label: "Activity", href: "/activity", group: "Manage", keywords: ["history", "log", "audit"] },
  { label: "Settings", href: "/settings", group: "Manage", keywords: ["account", "privacy", "subscription", "backup"] },
  { label: "Theme", href: "/theme", group: "Manage", keywords: ["amoled", "dark", "light"] },
  { label: "Trash", href: "/trash", group: "Manage", keywords: ["deleted", "restore"] },
];
