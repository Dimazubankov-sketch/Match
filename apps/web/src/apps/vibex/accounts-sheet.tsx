import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RiCheckLine, RiCloseLine, RiPencilLine } from "@remixicon/react";

import { VibexAvatar as Avatar } from "@/brand/brand";
import { cx } from "@/lib/cx";
import { errorMessage } from "@/lib/errors";
import { useT } from "@/lib/i18n";
import { Spinner } from "@/ui/controls";
import { Sheet, toast } from "@/ui/overlays";
import { switchVibexProfile, useOtherProfilesUnread, useVibexProfiles, useVibexSession, vibexAuth } from "./vibex-session";

/**
 * Update 6 — «Учётные записи» of Vibex: the Vibex profiles signed in in this browser, the active one
 * ticked. A tap switches Vibex to that profile at once, without a password and without a reload: only
 * Vibex changes (feed, chats, profile, settings); the VOIDEX account, the desktop, VoidOps, files and
 * other apps stay as they are. The pencil shows «Выйти» for each profile (that Vibex sign-in alone ends).
 * «Войти в другой профиль» opens Vibex's sign-in (VoidOps address + Vibex password).
 */
export function AccountsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const q = useVibexProfiles();
  const active = useVibexSession((s) => s.active);
  const unread = useOtherProfilesUnread();
  const profiles = q.data ?? [];
  const VIBEX_PROFILES_MAX=profiles.some(p=>p.premium)?4:2

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast({ title: errorMessage(t, err), tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} width={420} testId="vibex-accounts">
      <div className="-mx-6 -mt-2 flex items-center gap-2 border-b border-border px-3 pb-3 pt-1">
        <button
          type="button"
          onClick={() => setEditing((e) => !e)}
          aria-pressed={editing}
          aria-label={editing ? t("common.done") : t("vibex.accounts.edit")}
          className="flex size-10 items-center justify-center rounded-full text-text hover:bg-surface-hover"
          data-testid="vibex-accounts-edit"
        >
          {editing ? <RiCheckLine className="size-[22px]" /> : <RiPencilLine className="size-[22px]" />}
        </button>
        <h2 className="flex-1 text-center text-[17px] font-semibold">{t("vibex.accounts.title")}</h2>
        <button type="button" onClick={onClose} aria-label={t("common.close")} className="flex size-10 items-center justify-center rounded-full text-text hover:bg-surface-hover" data-testid="vibex-accounts-close">
          <RiCloseLine className="size-6" />
        </button>
      </div>

      <ul className="-mx-3 py-2" data-testid="vibex-accounts-list">
        {profiles.map((p) => {
          const on = p.sessionId === active;
          return (
            <motion.li key={p.sessionId} layout="position" className="flex items-center">
              <AnimatePresence initial={false}>
                {editing && (
                  <motion.button
                    type="button"
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: 40, opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 40 }}
                    disabled={!!busy}
                    onClick={() => void run(`out:${p.sessionId}`, () => vibexAuth.signOut(p.sessionId))}
                    aria-label={`${t("vibex.accounts.signOut")}: ${p.address}`}
                    className="flex shrink-0 items-center justify-center overflow-hidden"
                    data-testid="vibex-account-sign-out"
                  >
                    {busy === `out:${p.sessionId}` ? (
                      <Spinner size={18} />
                    ) : (
                      <span className="flex size-[22px] items-center justify-center rounded-full bg-danger text-white">
                        <span className="h-[2px] w-[10px] rounded-full bg-white" />
                      </span>
                    )}
                  </motion.button>
                )}
              </AnimatePresence>
              <button
                type="button"
                disabled={on || editing || !!busy}
                onClick={() => {
                  switchVibexProfile(p.sessionId);
                  onClose();
                }}
                className={cx("flex min-w-0 flex-1 items-center gap-3 rounded-[16px] px-3 py-2.5 text-left", !on && !editing && "hover:bg-surface-hover")}
                aria-current={on ? "true" : undefined}
                data-testid="vibex-account"
                data-user-id={p.profileId}
                data-session-id={p.sessionId}
                data-active={on || undefined}
              >
                <Avatar name={p.name} userId={p.profileId} version={p.avatarVersion} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold text-text">{p.name || p.address}</span>
                  <span className="block truncate text-[14px] text-text-tertiary">{p.address}</span>
                </span>
                {!on && (unread[p.sessionId] ?? 0) > 0 && (
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-danger px-1.5 text-[12px] font-semibold text-white" data-testid="vibex-account-unread" aria-label={t("vibex.accounts.unread")}>
                    {unread[p.sessionId]! > 99 ? "99+" : unread[p.sessionId]}
                  </span>
                )}
                {on && (
                  <span className="flex size-7 items-center justify-center rounded-full bg-primary text-white" aria-label={t("vibex.accounts.active")}>
                    <RiCheckLine className="size-[18px]" />
                  </span>
                )}
              </button>
            </motion.li>
          );
        })}
      </ul>

      {profiles.length === 0 && (
        <p className="px-3 pb-2 text-center text-[14px] text-text-tertiary" data-testid="vibex-accounts-empty">
          {t("vibex.accounts.none")}
        </p>
      )}
      {/* Update 8: «Добавить профиль» steps aside while profiles are being edited (as in the reference video). */}
      <AnimatePresence initial={false}>
        {!editing && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 38 }} className="overflow-hidden">
            <button
              type="button"
              disabled={!!busy || profiles.length >= VIBEX_PROFILES_MAX}
              onClick={() => {
                useVibexSession.getState().setAdding(true);
                onClose();
              }}
              className="pressable mt-1 h-[52px] w-full rounded-full bg-surface-secondary text-[16px] font-semibold text-text hover:bg-surface-hover disabled:opacity-50"
              data-testid="vibex-accounts-add"
            >
              {t("vibex.accounts.add")}
            </button>
            {profiles.length >= VIBEX_PROFILES_MAX && <p className="mt-3 px-1 text-center text-[12.5px] leading-snug text-text-tertiary">{t("vibex.accounts.full", { n: VIBEX_PROFILES_MAX })}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

/** Update 6 · D1: the account mark (a person in a circle with a small plus), outlined like the reference. */
export function AccountPlusIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden data-testid="vibex-account-icon">
      <path d="M17.6 4.9A9.2 9.2 0 1 0 21.1 11" />
      <circle cx="11.5" cy="10" r="3.1" />
      <path d="M5.6 18.4c1.3-2.1 3.4-3.3 5.9-3.3s4.6 1.2 5.9 3.3" />
      <path d="M20 1.8v5M17.5 4.3h5" />
    </svg>
  );
}
