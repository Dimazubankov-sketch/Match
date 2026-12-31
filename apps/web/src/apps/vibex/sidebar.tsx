import {RiArticleLine,RiRocket2Line} from "@remixicon/react"
import { useState, type ComponentType } from "react";
import {
  RiChat3Line,
  RiBookmarkLine,
  RiHome5Line,
  RiNotification3Line,
  RiSearchLine,
  RiSettings4Line,
  RiUser3Line,
} from "@remixicon/react";
import { VibexMark } from "@/brand/brand";
import { AccountPlusIcon, AccountsSheet } from "./accounts-sheet";
import { cx } from "@/lib/cx";
import { MenuGlyph } from "./header";
import { useT, type MessageKey } from "@/lib/i18n";
import { useWindow } from "@/os/window-context";
import { useActivityCount, useChats } from "./data";
import { useVibex, type VibexSection } from "./store";

/** Width of the phone drawer (px). */
export const DRAWER_WIDTH = 288;
/** The PC rail (Step 2.8: larger rows and type, the same on PC and in the phone drawer). */
export const RAIL_WIDTH = 264;
export const RAIL_COLLAPSED = 68;

interface Row {
  key: VibexSection;
  label: MessageKey;
  icon: ComponentType<{ className?: string }>;
}

/**
 * Vibex side menu (Step 2.3, enlarged in Step 2.8): the Vibex mark on top, the sections (Step 2.9:
 * «Закладки» is a tab of «История», «Сообщения» are «Чаты»), and Settings at the bottom: Vibex's OWN
 * settings screen. Update 6 · D1: the account card is gone; «Учётная запись» (the accounts sheet) is the
 * button in the top right corner on phones (where the close button was: the menu closes with a swipe,
 * a tap on the screen beside it or Esc) and the row above «Настройки» on PC.
 */
const MAIN: Row[] = [
  { key: "me", label: "vibex.nav.profile", icon: RiUser3Line },

  { key: "feed", label: "vibex.nav.home", icon: RiHome5Line },
  { key: "chats", label: "vibex.nav.messages", icon: RiChat3Line },
  { key: "people", label: "vibex.nav.search", icon: RiSearchLine },
  { key: "activity", label: "vibex.nav.activity", icon: RiNotification3Line },
  { key: "history", label: "vibex.nav.history", icon: RiBookmarkLine },
];

export function SidebarPanel({ variant, collapsed = false, onToggle, onClose }: { variant: "rail" | "drawer"; collapsed?: boolean; onToggle?: () => void; onClose?: () => void }) {
  const t = useT();
  const section = useVibex((s) => s.section);
  const stack = useVibex((s) => s.stack);
  const go = useVibex((s) => s.go);
  const unread = (useChats().data ?? []).reduce((n, c) => n + c.unread, 0);
  const activityUnread = useActivityCount().data?.unread ?? 0;
  const showStudio=useVibex(s=>s.showStudio)
  const showBots=useVibex(s=>s.showBots)
  const showPremium=useVibex(s=>s.showPremium)
  const showArticles=useVibex(s=>s.showArticles)
  const rail = variant === "rail";
  const [accounts, setAccounts] = useState(false);
  const pick = (key: VibexSection) => {
    go(key);
    onClose?.();
  };

  const item = (row: Row) => {
    const selected = (row.key === section || (row.key === "history" && section === "bookmarks")) && !stack.length;
    const Icon = row.icon;
    const badge = row.key === "chats" ? unread : row.key === "activity" ? activityUnread : 0;
    return (
      <button
        key={row.key}
        type="button"
        onClick={() => pick(row.key)}
        aria-current={selected ? "page" : undefined}
        title={collapsed ? t(row.label) : undefined}
        className={cx(
          "relative flex items-center text-left font-medium transition",
          "h-12 rounded-[14px] text-[15.5px]",
          collapsed ? "justify-center" : "gap-3 px-3",
          selected ? "bg-primary/10 text-primary" : "text-text hover:bg-surface-hover",
        )}
        data-testid={`vibex-nav-${row.key}`}
      >
        <Icon className={cx("size-[22px] shrink-0", selected ? "text-primary" : "text-text-secondary")} />
        {!collapsed && <span className="flex-1 truncate">{t(row.label)}</span>}
        {badge > 0 && (
          <span
            className={cx("flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-primary px-1.5 text-[12px] font-semibold text-white", collapsed && "absolute right-0.5 top-0.5 h-4 min-w-4 px-1 text-[10px]")}
            data-testid="vibex-unread"
          >
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside data-drawer={variant==="drawer"||undefined}
      className={cx(
        "flex h-full flex-col overflow-y-auto bg-surface transition-[width] duration-300 ease-out",
        variant === "rail" && "shrink-0 border-r",
        collapsed ? "px-2 py-3" : "px-3 py-3",
        variant === "drawer" && "pb-[max(env(safe-area-inset-bottom),16px)]",
        variant === "drawer" && "w-full",
      )}
      style={rail ? { width: collapsed ? RAIL_COLLAPSED : RAIL_WIDTH } : undefined}
      data-testid="vibex-sidebar"
    >
      <BrandRow drag={variant === "rail"} className={cx("flex items-center pb-2", collapsed ? "flex-col gap-2 pt-1" : "justify-between pl-1.5")}>
        <div className="flex items-center gap-2" data-system-ui>
          {/* Update 6 · D1: the mark itself, without the app tile behind it. */}
          <VibexMark className="size-10" />
          {!collapsed && <span className="text-[24px] font-bold tracking-[-0.055em] text-text">{t("vibex.title")}</span>}
        </div>
        {variant === "drawer" ? (
          <button
            type="button"
            onClick={() => setAccounts(true)}
            aria-label={t("vibex.accounts.open")}
            title={t("vibex.accounts.open")}
            className="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-text shadow-tile transition hover:bg-surface-hover"
            data-testid="vibex-accounts-open"
          >
            <svg aria-hidden className="size-[26px] text-text-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="8" r="4.5"/><path d="M2 21v-1a8 6 0 0 1 16 0v1H2ZM20 2v6m-3-3h6"/></svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? t("vibex.nav.expand") : t("vibex.nav.collapse")}
            title={collapsed ? t("vibex.nav.expand") : t("vibex.nav.collapse")}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-text-secondary transition hover:bg-surface-hover hover:text-text"
            data-testid="vibex-sidebar-toggle"
          >
            {/* Step 2.12: the same menu mark as the phone header (it opens / folds this menu). */}
            <MenuGlyph className="size-[20px]" />
          </button>
        )}
      </BrandRow>

      <nav className="flex shrink-0 flex-col gap-0.5" data-testid="vibex-nav">
        {MAIN.map(item)}
        <button type="button" aria-label="Статьи" onClick={()=>{onClose?.();showArticles(true)}} className={cx("flex h-12 items-center rounded-[14px] text-[15.5px] font-medium text-text hover:bg-surface-hover",collapsed?"justify-center":"gap-3 px-3")}>
          <RiArticleLine className="size-[22px] shrink-0 text-text-secondary"/>{!collapsed&&"Статьи"}
        </button>
        <button type="button" aria-label="Мои боты" onClick={()=>{onClose?.();showBots(true)}} className={cx("flex h-12 items-center rounded-[14px] text-[15.5px] font-medium text-text",collapsed?"justify-center":"gap-3 px-3")}>
          <svg className="size-[22px] text-text-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="7.5" width="16" height="13" rx="3"/><path d="M12 7V3m-2 0h4M4 12H2m18 0h2M8 13v2m8-2v2"/></svg>
          {!collapsed&&"Мои боты"}
        </button>
        <button type="button" aria-label="Подписки" onClick={()=>{onClose?.();showPremium(true)}} className={cx("flex h-12 items-center rounded-[14px] text-[15.5px] font-medium text-text hover:bg-surface-hover",collapsed?"justify-center":"gap-3 px-3")}>
          <svg aria-hidden className="size-[22px] text-text-secondary" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="none"><path d="M4 19 2 7l6 4 4-7 4 7 6-4-2 12Z"/></svg>{!collapsed&&"Подписки"}
        </button>
        <button type="button" aria-label="Творческая студия" onClick={()=>{onClose?.();showStudio(true)}} className={cx("hover:bg-surface-hover flex h-12 items-center rounded-[14px] text-[15.5px] font-medium text-text",collapsed?"justify-center":"gap-3 px-3")}>
          <RiRocket2Line className="size-[22px] text-text-secondary"/>{!collapsed&&"Творческая студия"}
        </button>
      </nav>
      {/* Settings sits at the bottom: the free space is between the sections and it, not under it. */}
      <div className="mt-auto flex flex-col gap-1 pt-3">
        <div className="mb-2 h-px bg-border" aria-hidden />
        {rail && (
          <button
            type="button"
            onClick={() => setAccounts(true)}
            title={collapsed ? t("vibex.accounts.open") : undefined}
            className={cx("relative flex h-12 items-center rounded-[14px] text-left text-[15.5px] font-medium text-text transition hover:bg-surface-hover", collapsed ? "justify-center" : "gap-3 px-3")}
            data-testid="vibex-accounts-open"
          >
            <AccountPlusIcon className="size-[22px] shrink-0 text-text-secondary" />
            {!collapsed && <span className="flex-1 truncate">{t("vibex.accounts.open")}</span>}
          </button>
        )}
        {item({ key: "settings", label: "vibex.nav.settings", icon: RiSettings4Line })}
      </div>
      <AccountsSheet open={accounts} onClose={() => setAccounts(false)} />
    </aside>
  );
}

/** On PC the brand row also moves the window (drag) and maximizes it (double click), like a title bar. */
function BrandRow({ drag, className, children }: { drag: boolean; className: string; children: React.ReactNode }) {
  const win = useWindow();
  const own = (e: React.PointerEvent | React.MouseEvent) => !(e.target as HTMLElement).closest("button, a, input");
  return (
    <div
      className={cx(className, drag && "min-h-11")}
      onPointerDown={drag ? (e) => own(e) && win.startDrag?.(e) : undefined}
      onDoubleClick={drag ? (e) => own(e) && win.toggleMaximize() : undefined}
    >
      {children}
    </div>
  );
}
