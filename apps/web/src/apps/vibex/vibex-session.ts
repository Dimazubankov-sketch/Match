import { useQueries, useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import type { VibexChatDto, VibexCodeSentDto, VibexSignedInDto } from "@voidex/shared";
import { api, setOwnVibexSession, setVibexSession } from "@/lib/api";
import { queryClient } from "@/lib/query";
import { useSession } from "@/lib/session";

/**
 * Update 6 — Vibex sign-in of its own, on the client.
 *
 * The profiles signed in in this browser come from the server (their tokens stay in an httpOnly
 * cookie). This tab remembers which one is active (a Vibex session id, not a secret) and sends it on
 * every Vibex request. Switching only swaps that id and drops Vibex's own cached data: the VOIDEX
 * session, the desktop, VoidOps, files and other apps stay exactly as they are, and nothing reloads.
 */
export const PROFILES_KEY = ["vibex-auth", "profiles"] as const;
/** What each signed-in profile has waiting (messages + activity), kept outside ["vibex"] so a switch does not drop it. */
const unreadKey = (sessionId: string) => ["vibex-auth", "unread", sessionId] as const;

const storageKey = () => `vx.vibex.active:${useSession.getState().user?.id ?? "-"}`;
function remembered(): string | null {
  try {
    return localStorage.getItem(storageKey());
  } catch {
    return null;
  }
}
function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(storageKey(), id);
    else localStorage.removeItem(storageKey());
  } catch {
    /* storage unavailable */
  }
}

interface VibexSessionState {
  /** The active Vibex session id (null: none chosen / signed out). */
  active: string | null;
  /** «Войти в другой профиль»: the sign-in screen is open over the signed-in profiles. */
  adding: boolean;
  set: (id: string | null) => void;
  setAdding: (v: boolean) => void;
}

export const useVibexSession = create<VibexSessionState>((set) => ({
  active: null,
  adding: false,
  set: (id) => {
    setVibexSession(id);
    remember(id);
    set({ active: id, adding: false });
  },
  setAdding: (adding) => set({ adding }),
}));

/** Drops everything Vibex cached for the previous profile, so nothing of it shows for the next one. */
function forgetVibexData() {
  queryClient.removeQueries({ queryKey: ["vibex"] });
  queryClient.removeQueries({queryKey:["match-avatar"]});
}

export function useVibexProfiles(enabled = true) {
  return useQuery({ queryKey: PROFILES_KEY, queryFn: () => api.get<VibexSignedInDto[]>("/api/vibex/auth/profiles"), staleTime: 30_000, refetchInterval: 20000, refetchOnWindowFocus:"always", enabled });
}

/** Picks the active profile once the list is known: the remembered one, else the first. */
export function settleActive(list: VibexSignedInDto[]) {
  setOwnVibexSession(list.find((p) => p.own)?.sessionId ?? null);
  const s = useVibexSession.getState();
  const ids = list.map((p) => p.sessionId);
  const wanted = s.active && ids.includes(s.active) ? s.active : (remembered() ?? "");
  const next = ids.includes(wanted) ? wanted : (ids[0] ?? null);
  if (next !== s.active) {
    if (s.active) forgetVibexData();
    s.set(next);
  }
}

export function switchVibexProfile(sessionId: string) {
  if (useVibexSession.getState().active === sessionId) return;
  forgetVibexData();
  useVibexSession.getState().set(sessionId);
}

export const vibexAuth = {
  signOut: async (sessionId: string) => {
    await api.post("/api/vibex/auth/sign-out", { sessionId });
    if (useVibexSession.getState().active === sessionId) {
      // The profile on screen signed out: Vibex goes on with another signed-in one (the account's own first), or asks to sign in.
      const left = (queryClient.getQueryData<VibexSignedInDto[]>(PROFILES_KEY) ?? []).filter((p) => p.sessionId !== sessionId);
      forgetVibexData();
      useVibexSession.getState().set((left.find((p) => p.own) ?? left[0])?.sessionId ?? null);
    }
    queryClient.removeQueries({ queryKey: unreadKey(sessionId) });
    await queryClient.invalidateQueries({ queryKey: PROFILES_KEY });
  },
};

/** A Vibex request or the stream said a profile's sign-in ended: refresh the list (Vibex then asks to sign in). */
export function onVibexSignInRequired(sessionId: string | null) {
  const s = useVibexSession.getState();
  if (sessionId && sessionId === s.active) {
    forgetVibexData();
    s.set(null);
  }
  if (sessionId) queryClient.removeQueries({ queryKey: unreadKey(sessionId) });
  void queryClient.invalidateQueries({ queryKey: PROFILES_KEY });
}

/** Something new reached a profile that is not on screen: its count refreshes. */
export function refreshUnread(sessionId: string) {
  void queryClient.invalidateQueries({ queryKey: unreadKey(sessionId) });
}

/** Messages and activity waiting in a profile that is not the active one (fetched as that profile). */
export function useOtherProfilesUnread(): Record<string, number> {
  const active = useVibexSession((s) => s.active);
  const others = (useVibexProfiles().data ?? []).filter((p) => p.sessionId !== active);
  const results = useQueries({
    queries: others.map((p) => ({
      queryKey: unreadKey(p.sessionId),
      staleTime: 60_000,
      retry: false,
      queryFn: async () => {
        const as = { headers: { "X-Vibex-Session": p.sessionId } };
        const [chats, activity] = await Promise.all([api.get<VibexChatDto[]>("/api/vibex/chats", as), api.get<{ unread: number }>("/api/vibex/activity/count", as)]);
        return chats.reduce((n, c) => n + c.unread, 0) + activity.unread;
      },
    })),
  });
  return Object.fromEntries(others.map((p, i) => [p.sessionId, results[i]?.data ?? 0]));
}

/**
 * The person Vibex acts as in this tab: the active profile (with its own name and photo), in the shape
 * the screens used to read from the VOIDEX session.
 */
export function useVibexSelf() {
  const active = useVibexSession((s) => s.active);
  const p = useVibexProfiles().data?.find((x) => x.sessionId === active);
  if (!p) return null;
  return { id: p.profileId, firstName: p.firstName, lastName: p.lastName, avatarVersion: p.avatarVersion, mailAddress: p.address };
}
