import { useEffect } from "react";
import type { NotificationDto, ServerEvent, VibexSignedInDto, VibexStreamFrame } from "@voidex/shared";
import { accessToken, refreshSession, setVibexSignInHandler } from "@/lib/api";
import { queryClient } from "@/lib/query";
import { useSession } from "@/lib/session";
import { popupNotification } from "@/os/notifications/popups";
import { receiveNotification } from "@/os/notifications/store";
import { toast } from "@/ui/overlays";
import { visibleChats } from "./store";
import { PROFILES_KEY, onVibexSignInRequired, refreshUnread, settleActive, useVibexProfiles, useVibexSession } from "./vibex-session";

/**
 * Update 6 — live events of every Vibex profile signed in in this browser, on ONE stream (not one per
 * conversation). The server checks each profile on it like any Vibex request and tags every event with the
 * Vibex session it belongs to, so events of different profiles never mix:
 *   - the profile on screen refreshes its lists as before;
 *   - the others only refresh their counts (shown in «Учётные записи»), and a new message for them shows a
 *     notice inside Vibex that names the profile;
 *   - the account's own profile also feeds the VOIDEX notification center (its pop-ups and sounds);
 *   - a sign-in that ends (sign-out, new password) arrives as `ended` and Vibex asks to sign in again.
 * No profile needs its owner's VOIDEX account to be signed in here.
 */

const STREAM_SILENCE_MS = 45_000;

/** The refresh of the Vibex screens when something happened in the profile on screen. */
function applyToActive(event: ServerEvent) {
  const inv = (queryKey: readonly unknown[], exact = false) => void queryClient.invalidateQueries({ queryKey, exact });
  switch (event.type) {
    case "vibex.message":
      inv(["vibex", "chats"]);
      inv(["vibex", "chat", event.conversationId]);
      inv(["vibex", "messages", event.conversationId]);
      break;
    case "vibex.message.deleted":
      inv(["vibex", "messages", event.conversationId]);
      inv(["vibex", "chats"]);
      break;
    case "vibex.message.updated":
      // Step 2.10: an edited message / a new pinned message.
      inv(["vibex", "messages", event.conversationId]);
      inv(["vibex", "chat", event.conversationId]);
      break;
    case "vibex.activity":
      // Step 2.10: the Vibex activity tab (badge at once, the list on its next look).
      queryClient.setQueryData(["vibex", "activity", "count"], { unread: event.unread });
      inv(["vibex", "activity"], true);
      break;
    case "vibex.feed":
      // Someone posted, edited, liked or commented: feeds and that post refresh.
      inv(["vibex", "feed"]);
      inv(["vibex", "posts"]);
      if (event.postId) {
        inv(["vibex", "post", event.postId]);
        inv(["vibex", "comments", event.postId]);
      }
      break;
    case "vibex.chats":
      inv(["vibex", "chats"]);
      if (event.conversationId) {
        inv(["vibex", "chat", event.conversationId]);
        // Update 2 · C4: a cleared history (pins, info tabs) shows at once.
        inv(["vibex", "messages", event.conversationId]);
        inv(["vibex", "chat-media", event.conversationId]);
      }
      break;
    case "vibex.presence":
      // Update 2 · C3: someone went online / offline (sent only to people allowed to see it).
      inv(["vibex", "chats"]);
      inv(["vibex", "chat"]);
      inv(["vibex", "profile", event.userId]);
      break;
    case "vibex.stories":
      inv(["vibex", "stories"]);
      break;
    case "vibex.profile":
      inv(["vibex", "profile", event.userId]);
      inv(["vibex", "me"]);
      break;
  }
}

/** A notification of Vibex for one of the signed-in profiles. */
function notify(profile: VibexSignedInDto, n: NotificationDto, active: boolean) {
  const chatId = n.target.chatId;
  const onScreen = active && !!chatId && visibleChats.has(chatId) && document.visibilityState === "visible";
  if (profile.own) {
    // The account's own profile: its notification center, pop-up and sound, as ever.
    receiveNotification(n);
    const muted = active && !!chatId && !!queryClient.getQueryData<{ id: string; muted?: boolean }[]>(["vibex", "chats"])?.some((c) => c.id === chatId && c.muted);
    popupNotification(n, { onScreen: onScreen || muted });
    return;
  }
  // Another profile signed in here has no VOIDEX center in this browser: the notice stays inside Vibex. It follows the
  // same rules as a system one: nothing when Vibex notifications are off in Settings, no text when previews are off,
  // and nothing for what that profile muted or switched off (the server never sends those).
  const prefs = useSession.getState().user?.preferences;
  if (onScreen || n.read || prefs?.apps?.vibex?.notifications === false) return;
  toast({ title: active ? n.title : `${profile.name}: ${n.title}`, body: prefs?.notifications.showPreview === false ? undefined : n.body || undefined });
}

function handle(frame: VibexStreamFrame) {
  if (frame.session === null) return;
  if ("ended" in frame) {
    onVibexSignInRequired(frame.session);
    return;
  }
  const profile = queryClient.getQueryData<VibexSignedInDto[]>(PROFILES_KEY)?.find((p) => p.sessionId === frame.session);
  if (!profile) return;
  const active = frame.session === useVibexSession.getState().active;
  const event = frame.event;
  if (event.type === "notification.new") {
    notify(profile, event.notification, active);
    if (!active) refreshUnread(frame.session);
    return;
  }
  if (event.type === "vibex.profile") void queryClient.invalidateQueries({ queryKey: PROFILES_KEY });
  if (active) applyToActive(event);
  else if (event.type === "vibex.message" || event.type === "vibex.activity" || event.type === "vibex.chats") refreshUnread(frame.session);
}

/** Mount once in the shell: keeps the list of signed-in profiles, the active one, and the stream. */
export function useVibexLive() {
  const signedIn = useSession((s) => s.status === "signedIn");
  const locked = useSession((s) => s.locked);
  const on = signedIn && !locked;
  const profiles = useVibexProfiles(on).data;
  const ids = (profiles ?? []).map((p) => p.sessionId).join(",");

  useEffect(() => {
    if (profiles) settleActive(profiles);
  }, [profiles]);

  useEffect(() => {
    setVibexSignInHandler(onVibexSignInRequired);
    return () => setVibexSignInHandler(null);
  }, []);

  useEffect(() => {
    if (!on || !ids) return;
    const timer=setInterval(()=>{ if(!document.hidden&&!queryClient.isMutating({mutationKey:["post-actions"]})) void queryClient.invalidateQueries({queryKey:["vibex"]}) },12000)
    return ()=>clearInterval(timer)
  },[on,ids])
}
