"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Ref,
} from "react";

import { NAV_ITEMS } from "@/lib/navigation";
import { ThemeToggle } from "@/components/theme/theme-toggle";

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="h-5 w-5"
    >
      {open ? (
        <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
      )}
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  );
}

function SidebarIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
      className="h-4 w-4"
    >
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path
        d={collapsed ? "M10 4.5v15" : "M9 4.5v15"}
        strokeLinecap="round"
      />
    </svg>
  );
}

function NavLink({
  href,
  label,
  active,
  collapsed = false,
  onClick,
  linkRef,
}: {
  href: string;
  label: string;
  active: boolean;
  collapsed?: boolean;
  onClick?: () => void;
  linkRef?: Ref<HTMLAnchorElement>;
}) {
  return (
    <Link
      ref={linkRef}
      href={href}
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={`flex min-w-0 items-center rounded-[var(--radius-input)] py-2 text-sm font-medium transition-[background-color,color,padding] duration-[var(--motion-fast)] ease-[var(--ease-out)] ${
        collapsed ? "justify-center px-2" : "gap-3 px-3"
      } ${
        active
          ? "bg-primary/12 text-foreground"
          : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-primary" : "bg-border"}`}
      />
      <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const firstDrawerLinkRef = useRef<HTMLAnchorElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  const isActive = useCallback(
    (href: string) => pathname === href || pathname.startsWith(`${href}/`),
    [pathname],
  );

  const closeDrawer = useCallback((returnFocus = true) => {
    setDrawerOpen(false);
    if (returnFocus) {
      menuButtonRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;

    firstDrawerLinkRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) return;

      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen, closeDrawer]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside
        id="desktop-navigation"
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-surface py-4 shadow-[var(--shadow-sm)] transition-[width,padding] duration-[var(--motion-base)] ease-[var(--ease-out)] lg:flex ${
          sidebarCollapsed ? "w-16 px-2" : "w-60 px-3 xl:w-64"
        }`}
      >
        <div
          className={`flex items-center pb-5 ${sidebarCollapsed ? "justify-center" : "gap-2 px-3"}`}
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-card)] bg-primary text-sm font-semibold text-primary-foreground">
            SH
          </span>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight">
                Student Helper
              </p>
              <p className="truncate text-xs text-foreground-muted">
                Study workspace
              </p>
            </div>
          )}
        </div>

        <nav aria-label="Workspace pages" className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              active={isActive(item.href)}
              collapsed={sidebarCollapsed}
            />
          ))}
        </nav>

        <div className="mt-4 border-t border-border pt-4">
          {sidebarCollapsed ? (
            <span
              className="block truncate px-2 text-center text-[10px] text-foreground-muted"
              title="Local session, no secrets"
            >
              Local
            </span>
          ) : (
            <>
              <p className="px-3 text-[11px] uppercase tracking-[0.08em] text-foreground-muted">
                Workspace
              </p>
              <p className="mt-2 truncate rounded-[var(--radius-input)] px-3 py-2 text-xs text-foreground-muted">
                Local session · <span className="text-foreground">No secrets</span>
              </p>
            </>
          )}
        </div>
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => closeDrawer()}
            className="absolute inset-0 h-full w-full bg-slate-950/45 backdrop-blur-[2px]"
          />
          <aside
            ref={drawerRef}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative flex h-full w-[min(18rem,86vw)] max-w-full flex-col border-r border-border bg-surface px-3 py-4 shadow-[var(--shadow-md)]"
          >
            <div className="flex items-center justify-between gap-2 px-2 pb-5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight">
                  Student Helper
                </p>
                <p className="truncate text-xs text-foreground-muted">
                  Navigation
                </p>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => closeDrawer()}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface text-foreground-muted"
              >
                <MenuIcon open />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex flex-1 flex-col gap-1">
              {NAV_ITEMS.map((item, index) => (
                <NavLink
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  active={isActive(item.href)}
                  onClick={() => closeDrawer(false)}
                  linkRef={index === 0 ? firstDrawerLinkRef : undefined}
                />
              ))}
            </nav>
          </aside>
        </div>
      )}

      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-[var(--motion-base)] ease-[var(--ease-out)] ${
          sidebarCollapsed ? "lg:pl-16" : "lg:pl-60 xl:pl-64"
        }`}
      >
        <header className="sticky top-0 z-20 flex h-14 min-w-0 items-center gap-2 border-b border-border bg-surface/95 px-3 backdrop-blur sm:px-4 lg:px-6">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label={drawerOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={drawerOpen}
            aria-controls="mobile-navigation"
            onClick={() => setDrawerOpen((open) => !open)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface text-foreground-muted lg:hidden"
          >
            <MenuIcon open={drawerOpen} />
          </button>

          <button
            type="button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="desktop-navigation"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] border border-border bg-surface text-foreground-muted lg:inline-flex"
          >
            <SidebarIcon collapsed={sidebarCollapsed} />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight sm:text-base">
              Student Helper Agent
            </p>
            <p className="hidden truncate text-xs text-foreground-muted sm:block">
              Grounded schedules, glossary, and study planning
            </p>
          </div>

          <Link
            href="/chat"
            aria-label="Start a new chat"
            title="Start a new chat"
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[var(--radius-input)] border border-border bg-surface px-3 text-sm font-medium text-foreground-muted shadow-[var(--shadow-sm)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-surface-muted hover:text-foreground"
          >
            <PlusIcon />
            <span className="hidden md:inline">New chat</span>
          </Link>

          <ThemeToggle />

          <div
            aria-label="Profile placeholder"
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-xs font-semibold text-foreground-muted sm:inline-flex"
          >
            ST
          </div>
        </header>

        <main
          id="main-content"
          className="min-w-0 flex-1 px-3 py-6 sm:px-4 lg:px-6 lg:py-8"
        >
          <div className="mx-auto w-full max-w-6xl min-w-0">{children}</div>
        </main>

        <nav
          aria-label="Bottom navigation"
          className="sticky bottom-0 z-20 grid grid-cols-6 border-t border-border bg-surface/95 px-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1 backdrop-blur lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className={`flex min-w-0 flex-col items-center gap-1 rounded-[var(--radius-input)] px-0.5 py-2 text-[10px] font-medium transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] ${
                  active ? "text-foreground" : "text-foreground-muted"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-primary" : "bg-border"}`}
                />
                <span className="w-full truncate text-center">
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
