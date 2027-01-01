import {useMessageUpdates} from "./message-updates"
import {Gift,Trash} from "./jelly"
import {LocationPicker,LocationCard,useBroadcast} from "./maps"
import {useQuickHeart,Badges} from "./reactions"
import {VibexAvatar as ForwardAvatar} from "@/brand/brand"
import {createContext as makeJump,useContext as useJump} from "react"
import {Poll,ChatPoll} from "./poll"
import {RiListRadio} from "@remixicon/react"
import {Mentions,highlighted} from "./mentions"
import {RiFileTextLine} from "@remixicon/react"
import {useDraft} from "./drafts"
import {SendArrow} from "./send-arrow"
import {BotRow,useInbox} from "./match-bot"
import {api} from "@/lib/api"
import {RiSearchLine} from "@remixicon/react"
import {ChatEvent,useWallpaper} from "./appearance"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { AnimatePresence, Reorder, motion, useDragControls, useReducedMotion } from "motion/react";
import {
  RiAttachment2,
  RiCheckDoubleLine,
  RiCheckLine,
  RiCloseLine,

  RiMapPin2Line,
  RiFileLine,
  RiImageLine,
  RiMenuLine,
  RiMic2Fill,
  RiMoreFill,
  RiPushpin2Fill,
  RiSendPlaneFill,
  RiShareForwardLine,
  RiPencilLine,
  RiReplyLine,
  RiVolumeMuteFill,
} from "@remixicon/react";
import { VIBEX_FILES_MAX, VIBEX_MESSAGE_MAX, chatSections, type VibexChatDto, type VibexChatOrder, type VibexFileDto, type VibexMessageDto } from "@voidex/shared";
import { cx } from "@/lib/cx";
import { errorMessage } from "@/lib/errors";
import { useFormFactor } from "@/lib/form-factor";
import { formatDate, formatShortDate, useLanguage, useT, type MessageKey } from "@/lib/i18n";
import { ATTACHMENT_ACCEPT } from "@/apps/mail/attachments";
import { NotesFileCard } from "@/apps/notes/card";
import { EmptyState, IconButton, Skeleton, Spinner } from "@/ui/controls";
import { toast } from "@/ui/overlays";
import { checkVibexFile, filesApi, markRead, useChat, useChats, useEditMessage, useFileUrl, useMessages, useSendMessage, useSetPins } from "./data";
import { FileChip, Lightbox } from "./media";
import { VideoMessageGlyph, VoiceBubble } from "./media-bubbles";
import { ForwardSheet, MessageMenu, SelectDot, SelectionBar, SwipeReplyIcon, useSwipeReply, type MessageMenuState } from "./message-actions";
import { CircleBubble } from "./circle-player";
import { type RecordKind, type Recording } from "./recorder";
import { RecordButton } from "./record-button";
import { CallSheet, type CallKind } from "./calls";
import { NestedPost, UnavailablePost } from "./posts";
import { markVisible, useVibex } from "./store";
import { ChatAvatar, GroupInfoSheet, chatTitle } from "./groups";
import { StoryHalo } from "./stories";
import { MediaMosaic } from "./mosaic";
import {useUploads,useUploadCount} from "./upload-drafts"
import {DraftMedia} from "./draft-media"
import {RiAddLine,RiCameraLine,RiArrowDownLine} from "@remixicon/react"
import { ChatHeader } from "./chat-header";
import { ChatInfo } from "./chat-info";
import { ChatTopPanel } from "./chat-top-panel";
import {TaskList,TaskEditor,Shortcuts} from "./chat-tools"
import {useVibexMe} from "./data"
import { useVibexSelf } from "./vibex-session";
import { PresenceDot } from "./presence";

const EASE = [0.22, 1, 0.36, 1] as const;
/** Press-and-hold before a chat's preview / menu opens (touch and mouse alike). */
const HOLD_MS = 320;
const MOVE_TOLERANCE = 8;

// ------------------------------------------------------------------ list

function Preview({ chat }: { chat: VibexChatDto }) {
  const t = useT();
  const owner=useVibexSelf()?.id||""
  const [draft]=useDraft(owner,chat.id)
  const count=useUploadCount(owner,chat.id)
  if(count&&!draft.trim())return <><b className="text-red-500 font-medium">{t("mail.draft")}</b> · Вложения ({count})</>
  if(draft.trim())return <><b className="text-red-500 font-medium">{t("mail.draft")}</b>{!(chat as any).privacy&&" · "+draft}</>
  if((chat as any).privacy)return <>Защищённый чат</>
  const m = chat.lastMessage;
  if (!m) return <span className="text-text-tertiary">{chat.group ? t("vibex.group.created") : t("vibex.chat.empty", { name: chat.peer?.firstName ?? "" })}</span>;
  if ((m as any).service) return <>{m.mine ? (m as any).offer ? "Вы изменили фон" : (m as any).acceptedOffer ? "Вы установили обои собеседника" : m.text : m.text}</>;
  // Groups: who wrote it.
  const author = chat.group && !m.mine ? chat.group.members.find((x) => x.id === m.senderId)?.firstName : null;
  // Step 2.11: voice and video messages read with their marks (the same video mark as the record button).
  const mark = m.kind === "voice" ? <RiMic2Fill className="-mt-0.5 mr-1 inline size-3.5 text-text-tertiary" /> : m.kind === "circle" ? <VideoMessageGlyph className="-mt-0.5 mr-1 inline size-[15px] text-text-tertiary" /> : null;
  const what = m.kind === "voice"
    ? t("vibex.voice.message")
    : m.kind === "circle"
      ? t("vibex.circle.message")
      : m.text
    ? m.text
    : m.notesCard
      ? `📄 ${m.notesCard.title}${m.notesCard.ext}`
    : m.sharedPost !== undefined
      ? t("vibex.chats.sharedPost")
      : m.files.some((f) => f.kind === "image")
        ? t("vibex.chats.photo")
        : t("vibex.chats.file");
  return (
    <>
      {m.mine && <span className="text-text-secondary">{t("vibex.chats.you")} </span>}
      {author && <span className="text-text-secondary">{author}: </span>}
      {mark}
      {m.kind === "text" && !m.text && m.files.length > 0 &&
        (m.files.some((f) => f.kind === "image") ? (
          <RiImageLine className="-mt-0.5 mr-1 inline size-3.5 text-text-tertiary" />
        ) : (
          <RiAttachment2 className="-mt-0.5 mr-1 inline size-3.5 text-text-tertiary" />
        ))}
      {what}
    </>
  );
}

function ChatRowBody({ chat, active }: { chat: VibexChatDto; active: boolean }) {
  const t = useT();
  const lang = useLanguage();
  const read = chat.lastMessage?.mine && chat.peerReadAt && chat.peerReadAt >= chat.lastMessage.createdAt;
  return (
    <>
      <StoryHalo personId={chat.peer?.id} gap="ring-[var(--chat-card)]">
        <ChatAvatar chat={chat} size={50} />
        {/* Update 2 · C3: in the list only «online» shows (a green dot); offline / hidden: nothing. */}
        {chat.peer?.presence?.state === "online" && <PresenceDot presence={chat.peer.presence} size={13} className="bottom-[1px] right-[1px]" ring="var(--chat-card, var(--surface))" />}
      </StoryHalo>
      <span className="min-w-0 flex-1 self-stretch py-[9px] pr-3">
        <span className="flex items-center gap-1">
          <span className={cx("min-w-0 truncate text-[15.5px] font-semibold tracking-[-0.01em]", active ? "text-primary-strong" : "text-text")}>{chatTitle(chat)}</span>
          {chat.muted && <RiVolumeMuteFill className="size-[14px] shrink-0 text-text-tertiary/80" aria-label={t("vibex.chats.muted")} data-testid="chat-muted" />}
          <span className="min-w-2 flex-1" />
          {chat.lastMessage?.mine &&
            (read ? <RiCheckDoubleLine className="size-[15px] shrink-0 text-primary" /> : <RiCheckLine className="size-[15px] shrink-0 text-text-tertiary" />)}
          <span className={cx("shrink-0 text-[12px] tabular-nums", chat.unread > 0 && !chat.muted ? "font-medium text-primary" : "text-text-tertiary", HOVER_HIDE)}>
            {chat.lastMessage ? formatShortDate(chat.lastMessage.createdAt, lang) : ""}
          </span>
        </span>
        <span className="mt-[3px] flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[14px] leading-snug text-text-secondary">
            <Preview chat={chat} />
          </span>
          {chat.pinnedPosition !== null && (
            <RiPushpin2Fill className={cx("size-[14px] shrink-0 rotate-45 text-text-tertiary/80", HOVER_HIDE)} aria-label={t("vibex.chats.pinnedOne")} data-testid="chat-pinned" />
          )}
          {chat.unread > 0 && (
            <span
              className={cx("flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[12px] font-semibold tabular-nums", chat.muted ? "bg-[var(--chat-badge-muted)] text-white" : "bg-primary text-white", HOVER_HIDE)}
              data-testid="chat-unread"
            >
              {chat.unread > 999 ? "999+" : chat.unread}
            </span>
          )}
        </span>
      </span>
    </>
  );
}

/**
 * Step 2.12: the avatar of a chat row is its own target (laid over the row's
 * avatar, outside the row's button): a tap opens the person's story when they
 * have one, else their profile (a group opens the chat). A long press does
 * what it does on the row (the preview), never the browser's image menu
 * (no callout, no save / download of the picture).
 */
function AvatarTap({ chat, actions, hold }: { chat: VibexChatDto; actions: ChatRowActions; hold: ReturnType<typeof useHold> }) {
  const t = useT();
  return (
    <button
      type="button"
      className="absolute left-2.5 top-1/2 size-[50px] -translate-y-1/2 select-none rounded-full [-webkit-touch-callout:none] [touch-action:pan-y]"
      aria-label={t("vibex.chats.avatarOpen", { name: chatTitle(chat) })}
      onClick={() => !hold.fired() && actions.onAvatar(chat)}
      onContextMenu={(e) => {
        e.preventDefault();
        actions.onMenu(chat, { x: e.clientX, y: e.clientY });
      }}
      onDragStart={(e) => e.preventDefault()}
      {...hold.handlers}
      data-testid="chat-avatar"
    />
  );
}

/** With a mouse, the row's [...] button takes the place of the time and the counter on hover. */
const HOVER_HIDE = "transition-opacity [@media(hover:hover)]:group-hover:opacity-0";

/**
 * Step 2.11: every chat is its own quiet card (semantic tokens: --chat-card,
 * --chat-card-shadow, --chat-card-active; light, Media / Notes looks and dark
 * each set them). The open chat (PC) reads as selected by tone and a thin
 * violet edge, never by a heavy border.
 */
function rowClass(active: boolean) {
  return cx(
    // Update 6 · D4: one continuous list — plain rows (no card, no line under each); avatars, type and
    // spacing separate them. The open chat (PC) keeps its tint.
    "vx-chat-row flex w-full items-center gap-3 rounded-[16px] pl-2.5 text-left transition-[background-color,box-shadow] duration-150",
    active ? "vx-chat-card-active" : "[@media(hover:hover)]:hover:bg-surface-hover active:bg-surface-hover",
  );
}

/** Step 2.9: what a chat row asks its list for — the preview (phones: long press) and the actions menu (PC: right click / [...]). */
export interface ChatRowActions {
  pinnedIds: string[];
  onPreview: (chat: VibexChatDto) => void;
  /** Step 2.12: a tap on the avatar: the person's story when there is one, else their profile. */
  onAvatar: (chat: VibexChatDto) => void;
  onMenu: (chat: VibexChatDto, at: { x: number; y: number }) => void;
}

/** Update 5 · 4: a row in the edit mode — a round check at the left; a tap selects instead of opening. */
export interface ChatRowEdit {
  selected: boolean;
  toggle: () => void;
}

/** Update 5 · 4: the selection circle of the edit mode (slides in at the row's left). */
function SelectCircle({ on }: { on: boolean }) {
  return (
    <span
      className={cx("flex size-[22px] items-center justify-center rounded-full border-[1.5px] transition-colors duration-150", on ? "border-primary bg-primary text-white" : "border-text-tertiary/60 bg-transparent")}
      data-testid="chat-select"
      data-on={on || undefined}
    >
      {on && <RiCheckLine className="size-[15px]" />}
    </span>
  );
}

/**
 * A chat row: a tap opens it. Step 2.9: a long press (touch) opens its preview; a right click or the
 * [...] button (mouse) its actions. Update 5 · 7: pinned chats behave the same — a long press is the
 * menu (with «Открепить»), never a drag; the pinned are rearranged only in the edit mode, by the handle.
 * Update 5 · 4: in the edit mode a tap selects the chat (the round check at the left).
 */
function ChatRow({ chat, actions, edit, handle }: { chat: VibexChatDto; actions: ChatRowActions; edit?: ChatRowEdit; handle?: ReactNode }) {
  const t = useT();
  const openChat = useVibex((s) => s.openChat);
  const activeId = useVibex((s) => s.chatId);
  const reduced = useReducedMotion();
  const hold = useHold({ onHold: (e) => (edit ? undefined : e.pointerType === "mouse" ? actions.onMenu(chat, { x: e.clientX, y: e.clientY }) : actions.onPreview(chat)) });
  const pinned = chat.pinnedPosition !== null;
  return (
    <div className="group relative flex items-center" data-testid="chat-row" data-chat-id={chat.id} data-pinned={pinned ? "true" : "false"} data-kind={chat.kind} data-selected={edit?.selected || undefined}>
      <AnimatePresence initial={false}>
        {edit && (
          <motion.button
            key="select"
            type="button"
            className="flex shrink-0 items-center justify-start overflow-hidden"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 36, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={reduced ? { duration: 0 } : { duration: 0.24, ease: EASE }}
            onClick={edit.toggle}
            aria-label={t("vibex.chats.selectOne", { name: chatTitle(chat) })}
            aria-pressed={edit.selected}
          >
            <span className="pl-1.5">
              <SelectCircle on={edit.selected} />
            </span>
          </motion.button>
        )}
      </AnimatePresence>
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          className={cx(rowClass(!edit && activeId === chat.id), "select-none", edit?.selected && "vx-chat-card-active")}
          onClick={() => {
            if (hold.fired()) return;
            if (edit) edit.toggle();
            else openChat(chat.id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!edit) actions.onMenu(chat, { x: e.clientX, y: e.clientY });
          }}
          {...hold.handlers}
        >
          <ChatRowBody chat={chat} active={!edit && activeId === chat.id} />
        </button>
        {!edit && <AvatarTap chat={chat} actions={actions} hold={hold} />}
        {!edit && (
          <IconButton
            label={t("vibex.post.more")}
            size="sm"
            // "!": IconButton is inline-flex itself; without it the button covered the time and unread badge on every row.
            className="absolute right-3 top-1/2 !hidden -translate-y-1/2 bg-surface shadow-tile [@media(hover:hover)]:group-hover:!inline-flex"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              actions.onMenu(chat, { x: r.left, y: r.bottom });
            }}
            data-testid="chat-row-menu"
          >
            <RiMoreFill className="size-4" />
          </IconButton>
        )}
      </div>
      {handle}
    </div>
  );
}

/**
 * After a press-and-hold the browser still delivers a click where the finger was
 * lifted — by then that spot is the menu's backdrop. Swallow that one click.
 */
function swallowNextClick() {
  const stop = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
    done();
  };
  const done = () => {
    window.removeEventListener("click", stop, true);
    window.clearTimeout(timer);
  };
  const clear=()=>window.setTimeout(done,0)
  window.addEventListener("pointerup",clear,{once:true,capture:true})
  window.addEventListener("pointerdown",done,{once:true,capture:true})
  window.addEventListener("click", stop, true);
  const timer = window.setTimeout(done, 700);
}

/**
 * Press-and-hold detector. Moving before the hold fires cancels it (that was a
 * scroll); `fired()` lets the click handler ignore the click that ends a hold.
 */
function useHold({ onHold, ms = HOLD_MS }: { onHold: (e: PointerEvent) => void; ms?: number }) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const cancel = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);
  return {
    fired: () => {
      const f = firedRef.current;
      firedRef.current = false;
      return f;
    },
    handlers: {
      onPointerDown: (e: ReactPointerEvent) => {
        if (e.button !== 0) return;
        firedRef.current = false;
        const native = e.nativeEvent;
        start.current = { x: e.clientX, y: e.clientY };
        timer.current = window.setTimeout(() => {
          timer.current = null;
          firedRef.current = true;
          if (native.pointerType !== "mouse") swallowNextClick();
          onHold(native);
        }, ms);
      },
      onPointerMove: (e: ReactPointerEvent) => {
        if (!start.current || !timer.current) return;
        if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MOVE_TOLERANCE) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: () => timer.current && cancel(),
    },
  };
}

/**
 * Update 5 · 4 / 7: a pinned chat in the edit mode. Only its handle (≡ at the right) moves it: press
 * the handle and drag it to a new place among the pinned; the rest slide out of the way, and the new
 * order is saved to the account on release. A long press anywhere else never starts a drag.
 */
function EditPinnedRow({ chat, actions, edit, lifted, onLift, onDrop }: { chat: VibexChatDto; actions: ChatRowActions; edit: ChatRowEdit; lifted: boolean; onLift: () => void; onDrop: () => void }) {
  const t = useT();
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={chat.id}
      dragListener={false}
      dragControls={controls}
      layout="position"
      className="relative list-none"
      style={{ zIndex: lifted ? 5 : 0, position: "relative" }}
      animate={{ scale: lifted ? 1.02 : 1 }}
      transition={{ duration: 0.2, ease: EASE }}
      onDragEnd={onDrop}
      data-lifted={lifted || undefined}
    >
      <motion.div
        className={cx("rounded-[22px]", lifted && "bg-surface")}
        animate={{ boxShadow: lifted ? "0 18px 42px rgba(30, 20, 80, 0.20), 0 2px 6px rgba(30, 20, 80, 0.08)" : "0 0 0 rgba(0,0,0,0)" }}
        transition={{ duration: 0.2 }}
      >
        <ChatRow
          chat={chat}
          actions={actions}
          edit={edit}
          handle={
            <button
              type="button"
              className="flex h-[58px] w-10 shrink-0 cursor-grab touch-none select-none items-center justify-center text-text-tertiary active:cursor-grabbing"
              aria-label={t("vibex.chats.dragHandle", { name: chatTitle(chat) })}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                onLift();
                controls.start(e);
              }}
              data-testid="chat-drag-handle"
            >
              <RiMenuLine className="size-5" />
            </button>
          }
        />
      </motion.div>
    </Reorder.Item>
  );
}

const SECTION_LABEL: Record<"pinned" | "chats" | "groups" | "all", MessageKey | null> = {
  pinned: "vibex.chats.pinned",
  chats: "vibex.chats.sectionChats",
  groups: "vibex.chats.sectionGroups",
  all: null,
};

/**
 * Step 2.9 chat list: «Закреплённые» always first (their own order), then «Чаты» and «Группы» in the
 * order chosen with the filter button, or one mixed list. Long press / right click: preview and actions
 * (see ChatsPane). Update 5 · 4: with `edit`, every row can be selected and the pinned show a handle
 * to rearrange them (saved to the account).
 */
export function ChatList({ actions, order, edit, category="all" }: { category?:string; actions: Omit<ChatRowActions, "pinnedIds">; order: VibexChatOrder; edit?: { selected: Set<string>; toggle: (id: string) => void } }) {
  const t = useT();
  const chats = useChats();
  const go = useVibex((s) => s.go);
  const setPins = useSetPins();
  const list = (chats.data ?? []).filter(c=>category==="all"||(c.peer?.bot?"bot":c.kind)===category);
  const serverPinned = useMemo(() => list.filter((c) => c.pinnedPosition !== null).sort((a, b) => a.pinnedPosition! - b.pinnedPosition!).map((c) => c.id), [list]);
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  // While a new order is being saved, the list keeps showing it (no jump back and forth).
  const pinnedIds = (localOrder ?? serverPinned).filter((id) => serverPinned.includes(id));
  const byId = useMemo(() => new Map(list.map((c) => [c.id, c])), [list]);
  const codeUntil=useInbox().data?.find(r=>r.mode==="bot")?.until
  const sections = useMemo(() => {
    const rows: Pick<VibexChatDto,"id"|"kind"|"lastMessageAt"|"pinnedPosition">[]=[...list]
    if(!edit&&(category==="all"||category==="bot"))rows.push({id:"match-bot",kind:"direct",pinnedPosition:null,lastMessageAt:codeUntil?new Date(codeUntil-120000).toISOString():""})
    return chatSections(rows,order).filter(s=>s.key!=="pinned")
  },[list,order,!!edit,codeUntil,category]);
  const rowActions: ChatRowActions = { ...actions, pinnedIds };
  const editOf = (id: string): ChatRowEdit | undefined => (edit ? { selected: edit.selected.has(id), toggle: () => edit.toggle(id) } : undefined);

  if (chats.isPending) {
    return (
      <div className="flex flex-col gap-2 p-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[70px] rounded-[20px]" />
        ))}
      </div>
    );
  }
  if (!list.length && (edit||category==="direct"||category==="group")) {
    return (
      <EmptyState
        icon={<RiSendPlaneFill className="size-7" />}
        title={t("vibex.chats.empty")}
        hint={t("vibex.chats.emptyHint")}
        action={
          <button type="button" className="pressable mt-1 rounded-2xl bg-primary px-4 py-2.5 text-[14px] font-semibold text-white" onClick={() => go("people")}>
            {t("vibex.chats.new")}
          </button>
        }
      />
    );
  }

  const header = (key: keyof typeof SECTION_LABEL) =>
    SECTION_LABEL[key] && (
      <div className="flex items-center gap-1.5 px-3 pb-1 pt-2.5 text-[12px] font-semibold uppercase tracking-wide text-text-tertiary" data-testid={`chat-section-${key}`}>
        {key === "pinned" && <RiPushpin2Fill className="size-3.5 rotate-45" />} {t(SECTION_LABEL[key]!)}
      </div>
    );

  return (
    <div className="flex flex-col px-2.5 pb-2" data-testid="chat-list" data-order={order} data-editing={edit ? "true" : undefined}>
      {pinnedIds.length > 0 && (
        <section data-testid="chat-section" data-key="pinned">
          {header("pinned")}
          {edit ? (
            <Reorder.Group axis="y" values={pinnedIds} onReorder={setLocalOrder} className="flex flex-col" data-testid="pinned-chats">
              {pinnedIds.map((id) => {
                const c = byId.get(id);
                return c ? (
                  <EditPinnedRow
                    key={id}
                    chat={c}
                    actions={rowActions}
                    edit={editOf(id)!}
                    lifted={dragging === id}
                    onLift={() => {
                      setLocalOrder(pinnedIds);
                      setDragging(id);
                    }}
                    onDrop={() => {
                      setDragging(null);
                      const next = localOrder ?? pinnedIds;
                      if (next.join() !== serverPinned.join()) setPins.mutate(next, { onSettled: () => setLocalOrder(null) });
                      else setLocalOrder(null);
                    }}
                  />
                ) : null;
              })}
            </Reorder.Group>
          ) : (
            <div className="flex flex-col" data-testid="pinned-chats">
              {pinnedIds.map((id) => {
                const c = byId.get(id);
                return c ? <ChatRow key={id} chat={c} actions={rowActions} /> : null;
              })}
            </div>
          )}
        </section>
      )}
      <div className="flex flex-col">
        {sections.map((sec, i) => (
          <section key={sec.key} className="flex flex-col" data-testid="chat-section" data-key={sec.key}>
            {/* Update 6 · D4: «Беседы сверху» / «Личные сверху»: one line between the two groups, no labels. */}
            {i > 0 && <hr className="mx-3 my-1.5 border-0 border-t border-border" data-testid="chat-group-divider" />}
            {sec.items.map((c) => (
              c.id==="match-bot"?<BotRow key={c.id}/>:<ChatRow key={c.id} chat={byId.get(c.id)!} actions={rowActions} edit={editOf(c.id)} />
            ))}
          </section>
        ))}
      </div>
      {dragging && <span className="sr-only">{t("vibex.chats.dragHint")}</span>}
    </div>
  );
}

// ---------------------------------------------------------- conversation

function dayKey(iso: string) {
  return new Date(iso).toDateString();
}

function Ticks({ msg, peerReadAt }: { msg: VibexMessageDto; peerReadAt: string | null }) {
  const t = useT();
  const read = !!peerReadAt && peerReadAt >= msg.createdAt;
  return read ? (
    <RiCheckDoubleLine className="size-[15px]" aria-label={t("vibex.chat.read")} data-testid="msg-read" />
  ) : (
    <RiCheckLine className="size-[15px]" aria-label={t("vibex.chat.sent")} data-testid="msg-sent" />
  );
}

/** Quote of the message a reply answers. */
const ReplyJump=makeJump<(id:string)=>void>(()=>{})
function ReplyQuote({ reply, mine, nameOf }: { reply: NonNullable<VibexMessageDto["replyTo"]>; mine: boolean; nameOf: NameOf }) {
  const t = useT();
  const me = useVibexSelf()!;
  const jump=useJump(ReplyJump)
  const who = reply.senderId === me.id ? t("vibex.chats.you") : nameOf(reply.senderId);
  const what =
    reply.kind === "voice"
      ? t("vibex.voice.message")
      : reply.kind === "circle"
        ? t("vibex.circle.message")
        : reply.text || t("vibex.chats.file");
  return (
    <button type="button" onClick={e=>{e.stopPropagation();jump(reply.id)}} className={cx("min-w-0 text-left mx-1.5 mt-1 rounded-[14px] border-l-[3px] px-2.5 py-1 text-[12.5px]", mine ? "border-white/70 bg-white/15" : "border-primary bg-primary/[0.07]")} data-testid="message-reply-quote">
      <span className={cx("block font-semibold", mine ? "text-white" : "text-primary")}>{who}</span>
      <span className={cx("line-clamp-1", mine ? "text-white/85" : "text-text-secondary")}>{what}</span>
    </button>
  );
}

/** Name of a chat participant by id (groups: whoever wrote; direct: the other person). */
type NameOf = (userId: string) => string;

function useNameOf(chat: VibexChatDto): NameOf {
  const t = useT();
  return useCallback(
    (id: string) => chat.peer?.name ?? chat.group?.members.find((m) => m.id === id)?.name ?? t("vibex.group.formerMember"),
    [chat, t],
  );
}

/** Step 2.10: what a message row asks its chat for (actions, multi-select). */
interface BubbleActions {
  onReply: (m: VibexMessageDto) => void;
  /** Long press / right click (or the delete button, straight on the delete choice). */
  onMenu: (m: VibexMessageDto, el: HTMLElement, deleting?: boolean) => void;
  /** Multi-select is on: a tap selects instead. */
  selecting: boolean;
  selected: boolean;
  onToggle: (m: VibexMessageDto) => void;
  /** This message's menu is open: it stays bright above the dimmed chat. */
  lifted: boolean;
}

function Bubble({
  msg:original,
  peerReadAt,
  tail,
  nameOf,
  author,
  actions,
}: {
  msg: VibexMessageDto;
  peerReadAt: string | null;
  tail: boolean;
  nameOf: NameOf;
  /** Groups: the sender's name above the first message of a run. */
  author?: string | null;
  actions: BubbleActions;
}) {
  const msg=useMessageUpdates(original)
  const t = useT();
  const lang = useLanguage();
  const [viewer, setViewer] = useState<number | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const quick=useQuickHeart(msg,setViewer)
  const images = msg.files.filter((f) => f.kind === "image" || (msg.kind === "text" && f.kind === "video"));
  const files = msg.files.filter((f) => (f.kind === "file" || f.kind === "audio") && msg.kind === "text");
  const time = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }).format(new Date(msg.createdAt));
  const mine = msg.mine;
  const { selecting, selected, lifted } = actions;
  const openMenu = (deleting?: boolean) => actions.onMenu(msg, bubble.current ?? row.current!, deleting);
  // Phones: press and hold a message for its actions; a mouse uses the right click (and the hover buttons).
  const hold = useHold({ onHold: (e) => !selecting && openMenu(), ms: 385 }).handlers;
  // Step 2.10: swipe left to reply (players keep their own drags).
  const swipe = useSwipeReply(() => actions.onReply(msg), !selecting);
  // Step 2.12: photos / videos alone (no text, file, quote, author): the media group itself is the bubble,
  // without the coloured frame of a bubble around it; the time sits on the media.
  const mediaOnly = images.length > 0 && !msg.text && !files.length && !msg.notesCard && msg.sharedPost === undefined && msg.kind === "text" && !msg.replyTo && !msg.story && !msg.forwardedFrom && !author;
  const meta = (
    <span className={cx("ml-auto flex shrink-0 items-center gap-0.5 text-[11px] tabular-nums", mediaOnly ? "text-white" : mine&&!msg.poll&&!msg.tasks&&!msg.location ? "text-white/75" : "text-text-tertiary")}>
      {msg.editedAt && (
        <span className="mr-0.5" data-testid="message-edited">
          {t("vibex.msg.edited")}
        </span>
      )}
      {time}
      {mine && <Ticks msg={msg} peerReadAt={peerReadAt} />}
    </span>
  );
  const replyButton = !selecting && (
    <button
      type="button"
      onClick={() => actions.onReply(msg)}
      aria-label={t("vibex.chat.reply")}
      title={t("vibex.chat.reply")}
      className="flex size-8 shrink-0 items-center justify-center self-center rounded-full text-text-tertiary opacity-0 transition hover:bg-surface-hover hover:text-text focus-visible:opacity-100 group-hover:opacity-100"
      data-testid="message-reply"
    >
      <RiReplyLine className="size-4" />
    </button>
  );
  const deleteButton = mine && !selecting && (
    <button
      type="button"
      onClick={() => openMenu(true)}
      aria-label={t("vibex.chat.delete")}
      title={t("vibex.chat.delete")}
      className="flex size-8 shrink-0 items-center justify-center self-center rounded-full text-text-tertiary opacity-0 transition hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
      data-testid="message-delete"
    >
      <Trash className="size-4" />
    </button>
  );
  const forwarded = msg.forwardedFrom && (
    <div className={cx("min-w-0 px-2.5 pt-1.5 text-[13px]",mine&&!msg.poll&&!msg.tasks?"text-white/90":"text-primary")} data-testid="message-forwarded">
      Переслано от
      <div className="flex items-center gap-1 font-semibold">
       <ForwardAvatar userId={msg.forwardedFrom.id} name={msg.forwardedFrom.name} version={msg.forwardedFrom.avatarVersion??0} size={16}/>
       <span className="truncate">{msg.forwardedFrom.name}</span>
      </div>
    </div>
  );

  const reduced=useReducedMotion()
  const inlineReactions=msg.kind==="text"&&!mediaOnly
  const reactions=<AnimatePresence initial={false}>
    {!!msg.reactions?.length&&<motion.div key="badges" className={cx("reaction-space",mine&&"justify-end")}
      initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
      transition={{duration:reduced?0:.22,ease:[.2,0,0,1]}}>
      <Badges msg={msg}/>
    </motion.div>}
  </AnimatePresence>
  const body =
    msg.kind === "circle" && msg.files[0] ? (
      <div ref={bubble} className="flex flex-col items-end gap-1">
        {forwarded}
        {msg.replyTo && <ReplyQuote reply={msg.replyTo} mine={false} nameOf={nameOf} />}
        <div className="relative">
          <CircleBubble file={msg.files[0]} durationMs={msg.durationMs} playback={{ chatId: msg.conversationId, messageId: msg.id, senderName: nameOf(msg.senderId) }} />
          <span className="pointer-events-none absolute bottom-1 right-1 flex items-center gap-0.5 rounded-full bg-black/40 px-2 py-[1px] text-[11px] tabular-nums text-white backdrop-blur-sm" data-testid="circle-time">
            {time}
            {mine && <Ticks msg={msg} peerReadAt={peerReadAt} />}
          </span>
        </div>
      </div>
    ) : mediaOnly ? (
      <div ref={bubble} className="relative w-[min(86%,420px)]" data-testid="message-media">
        <MediaMosaic items={images.map((f) => ({ key: f.id, kind: f.kind === "video" ? "video" : "image", file: f }))} onOpen={quick.view} fill />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 flex items-center rounded-full bg-black/45 px-2 py-0.5 backdrop-blur-sm" data-testid="message-media-meta">
          {meta}
        </span>
      </div>
    ) : (
      <div
        ref={bubble}
        data-voice={msg.kind==="voice"||undefined}
        data-reactions={inlineReactions&&!images.length&&!msg.poll&&!msg.location&&!msg.tasks?new Set(msg.reactions).size:undefined}
        className={cx(
          "flex flex-col gap-1.5 overflow-hidden",
          // Step 2.12: with photos the bubble is as wide as they are and they reach its edges (no coloured frame).
          images.length > 0 ? "w-[min(84%,400px)] pb-0.5" : "max-w-[min(80%,520px)]",
          (msg.poll||msg.tasks||msg.location) ? "w-[min(68vw,320px)] bg-surface text-text shadow-tile" : mine ? "match-sent bg-primary text-white" : "match-received bg-surface text-text shadow-tile",
          "rounded-[18px]",
          tail && (mine ? "rounded-br-[6px]" : "rounded-bl-[6px]"),
        )}
      >
        {(author||msg.poll) && (
          <span className="truncate px-2.5 pt-1 text-[12.5px] font-semibold text-primary" data-testid="message-author">
            {author||nameOf(msg.senderId)}
          </span>
        )}
        {msg.gift&&<div className="flex flex-col items-center gap-1 px-5 pt-4"><Gift size={52}/><b>Match Premium</b><small>До {new Date(msg.gift.until).toLocaleDateString('ru-RU')}</small></div>}
        {msg.automated&&<small className="px-3 pt-1 font-medium opacity-75">Автоответ</small>}
        {forwarded}
        {(msg.story || msg.replyTo) && (
          <div className={cx("flex flex-col gap-1.5", images.length > 0 && "px-1 pt-1")}>
            {msg.story && <StoryReplyRef story={msg.story} mine={mine} />}
            {msg.replyTo && <ReplyQuote reply={msg.replyTo} mine={mine&&!msg.poll&&!msg.tasks} nameOf={nameOf} />}
          </div>
        )}
        {msg.kind === "voice" && msg.files[0] && <VoiceBubble file={msg.files[0]} durationMs={msg.durationMs} mine={mine} playback={{ chatId: msg.conversationId, messageId: msg.id, senderName: nameOf(msg.senderId) }} />}
        {images.length > 0 && (
          // Step 2.11: a Telegram-like mosaic (one outer radius, thin gaps, no empty cells).
          <MediaMosaic items={images.map((f) => ({ key: f.id, kind: f.kind === "video" ? "video" : "image", file: f }))} onOpen={quick.view} fill flat />
        )}
        {files.map((f) => (
          <div key={f.id} className={images.length > 0 ? "px-1" : undefined}>
            <FileChip file={f} tone={mine ? "mine" : "default"} />
          </div>
        ))}
        {msg.notesCard && (
          <div className="px-1 pt-1">
            <NotesFileCard card={msg.notesCard} tone={mine ? "mine" : "default"} />
          </div>
        )}
        {msg.sharedPost !== undefined && (
          <div className="w-[300px] max-w-full text-text" data-testid="message-shared-post">
            <div className={cx("flex items-center gap-1 px-2 pb-1 text-[12px]", mine ? "text-white/80" : "text-text-tertiary")}>
              <RiShareForwardLine className="size-3.5" /> {t("vibex.chats.sharedPost")}
            </div>
            {msg.sharedPost ? <NestedPost post={msg.sharedPost} /> : <UnavailablePost className="bg-surface" />}
          </div>
        )}
        {msg.location?<><LocationCard message={msg}/><div className="flex px-3 pb-2">{meta}</div></>:msg.tasks?<><TaskList msg={msg}/><div className="flex px-3 pb-2">{meta}</div></>:msg.poll?<div className="min-w-0 pb-1.5">
          <div className="whitespace-pre-wrap px-2.5 pt-1.5 text-[16px] font-semibold leading-tight [overflow-wrap:anywhere]">{msg.text}</div>
          <Poll chat poll={msg.poll} url={"/api/vibex/chats/"+msg.conversationId+"/vote/"+msg.id}/>
          <div className="flex px-2.5">{meta}</div>
        </div>:<div className="flex items-end gap-2 px-3 pb-[5px] pt-[6px]">
          {msg.text && (
            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[15px] leading-[1.36]" data-selectable={!selecting || undefined}>
              {highlighted(msg.text)}
            </p>
          )}
          {meta}
        </div>}
        {inlineReactions&&reactions}
      </div>
    );

  return (
    <div
      ref={row}
      className={cx("group relative flex w-full items-center gap-1", lifted && "opacity-0", selecting && "cursor-pointer rounded-2xl", selected && "bg-primary/[0.08]")}
      data-testid="message"
      data-message-id={msg.id}
      data-mine={mine}
      data-kind={msg.kind === "circle" && msg.files[0] ? "circle" : msg.kind}
      data-selected={selected || undefined}
      onContextMenu={(e) => {
        if (selecting) return;
        e.preventDefault();
        openMenu();
      }}
      // Multi-select: a tap anywhere on the row selects it (nothing inside reacts).
      onClickCapture={(e) => {
        if (!selecting) {
          const target=e.target as Element
          if(!lifted&&bubble.current?.contains(target)&&!target.closest('[data-testid=preview-messages]')&&
             (target.closest('[data-testid=mosaic-tile]')||!target.closest('a,input,label,video,audio,button,[role=button],[data-gesture-owner]'))) {
            if(quick.tap(e)){e.preventDefault();e.stopPropagation()}
          }
          return
        }
        e.preventDefault();
        e.stopPropagation();
        actions.onToggle(msg);
      }}
      {...hold}
      onPointerDown={(e) => {
        hold.onPointerDown(e);
        swipe.handlers.onPointerDown(e);
      }}
      onPointerMove={(e) => {
        hold.onPointerMove(e);
        swipe.handlers.onPointerMove(e);
      }}
      onPointerUp={(e) => {
        hold.onPointerUp();
        swipe.handlers.onPointerUp(e);
      }}
      onPointerCancel={() => {
        hold.onPointerCancel();
        swipe.handlers.onPointerCancel();
      }}
    >
      {selecting && <SelectDot on={selected} />}
      <motion.div className={cx("min-w-0 flex-1",selecting&&"pointer-events-none")} style={{ x: swipe.x }}>
        <div className={cx("flex min-w-0 items-center gap-1",mine?"justify-end":"justify-start")}>
          {deleteButton}
          {mine && replyButton}
          {body}
          {!!quick.burst&&<span key={quick.burst} className="heart-burst" aria-hidden>❤️</span>}
          {!mine && replyButton}
        </div>
        {!inlineReactions&&reactions}
      </motion.div>
      <SwipeReplyIcon progress={swipe.icon} />
      <Lightbox files={images} index={viewer} onIndex={setViewer} />
    </div>
  );
}

/** Step 2.11: the story a message answers (its picture while it is there, a note once it is gone). */
function StoryReplyRef({ story, mine }: { story: NonNullable<VibexMessageDto["story"]>; mine: boolean }) {
  const t = useT();
  const me = useVibexSelf()?.id;
  const { data: src } = useFileUrl(story.file?.id ?? null);
  return (
    <div className={cx("flex items-center gap-2.5 px-2 pt-1", mine ? "text-white/85" : "text-text-secondary")} data-testid="message-story">
      <span className={cx("relative h-[72px] w-[46px] shrink-0 overflow-hidden rounded-[10px]", mine ? "bg-white/20" : "bg-surface-secondary")}>
        {src && (story.kind === "video" ? <video src={src} muted playsInline preload="metadata" className="size-full object-cover" /> : <img src={src} alt="" loading="lazy" draggable={false} className="size-full object-cover" />)}
      </span>
      <span className="min-w-0 text-[12.5px] leading-snug">
        <span className="block font-medium">{t(story.ownerId === me ? "vibex.stories.replyToYours" : "vibex.stories.replyTo")}</span>
        {!story.file && <span className="block opacity-80">{t("vibex.stories.gone")}</span>}
      </span>
    </div>
  );
}

/**
 * Step 2.9: a chat's latest messages for its preview — read-only, and it
 * never marks anything read (no POST /read: the badge, the read marker and
 * the other person's receipts stay as they are).
 */
export function ChatPreviewMessages({ chat }: { chat: VibexChatDto }) {
  return <Messages chat={chat} preview />;
}

/** Step 2.10: what the conversation hands its message list (actions, multi-select, the open menu). */
interface ListActions {
  onReply: (m: VibexMessageDto) => void;
  onMenu: (m: VibexMessageDto, el: HTMLElement, deleting?: boolean) => void;
  selection: Set<string> | null;
  onToggle: (m: VibexMessageDto) => void;
  menuId: string | null;
  /** The loaded messages (for the selection bar). */
  onItems?: (items: VibexMessageDto[]) => void;
}

const NO_ACTIONS: ListActions = { onReply: () => undefined, onMenu: () => undefined, selection: null, onToggle: () => undefined, menuId: null };

function ServiceItem({m,open,lifted}:any){
 const el=useRef<HTMLDivElement>(null)
 const show=()=>open(m,el.current,true)
 const hold=useHold({onHold:show,ms:385})
 return <div ref={el} {...hold.handlers} style={{opacity:lifted?0:1}} className="mx-auto w-fit max-w-full select-none" onContextMenu={e=>{e.preventDefault();show()}} onKeyDown={e=>{if(e.key==="Enter")show()}} tabIndex={0}><ChatEvent m={m}/></div>
}

function Messages({ chat, actions = NO_ACTIONS, preview = false }: { chat: VibexChatDto; actions?: ListActions; preview?: boolean }) {
  const t = useT();
  const lang = useLanguage();
  const q = useMessages(chat.id);
  const history=useRef<HTMLDivElement>(null)
  const [away,jump]=useState(false)
  const reduced=useReducedMotion()
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const top = useRef<HTMLDivElement>(null);
  const nameOf = useNameOf(chat);
  const { onItems } = actions;
  useEffect(() => onItems?.(items), [items, onItems]);

  // Load older messages when the top comes into view.
  useEffect(() => {
    if (!q.hasNextPage || !top.current) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && !q.isFetchingNextPage && void q.fetchNextPage(), { rootMargin: "300px" });
    io.observe(top.current);
    return () => io.disconnect();
  }, [q.hasNextPage, q.isFetchingNextPage, q.fetchNextPage, q]);

  // Reading: everything on screen counts as read.
  const newest = items[0];
  useEffect(() => {
    if (preview || !newest || newest.mine || document.visibilityState !== "visible") return;
    void markRead(chat.id).catch(() => undefined);
  }, [newest?.id, chat.id, preview]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isPending) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (!items.length && (preview||!chat.typing?.length)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-text-tertiary">
        <ChatAvatar chat={chat} size={72} />
        <span className="text-[15px]">{chat.group ? t("vibex.group.emptyHint") : t("vibex.chat.empty", { name: chat.peer?.firstName ?? "" })}</span>
      </div>
    );
  }
  // Rendered bottom-up (column-reverse keeps the newest at the bottom without scroll math).
  return (
    <>
    <div ref={history} onScroll={preview?undefined:e=>jump(e.currentTarget.scrollTop < -70)}
      className="scroll-area flex flex-1 flex-col-reverse gap-[3px] overflow-x-hidden px-2.5 pb-2 sm:px-5"
      style={{ paddingBottom:preview?8:"calc(var(--composer-height,0px) + 6px)", paddingTop: preview ? 64 : "calc(var(--chat-top, 0px) + 10px)" }}
      data-no-copy={(chat.privacy||chat.group?.noCopy)||undefined} onCopy={e=>{if((chat.privacy||chat.group?.noCopy))e.preventDefault()}}
      data-testid={preview ? "preview-messages" : "messages"}
    >
      {!preview&&!!chat.typing?.length&&<div className="typing-wrap" role="status">
        {chat.group&&<small>{chat.typing.join(", ")} {chat.typing.length>1?"печатают":"печатает"}</small>}
        <span aria-label="Печатает"><i/><i/><i/></span>
      </div>}
      {items.map((m, i) => {
        if ((m as any).service) return <ServiceItem key={m.id} m={m} open={actions.onMenu} lifted={actions.menuId===m.id}/>;
        const older = items[i + 1];
        const newer = items[i - 1];
        const tail = !newer || newer.mine !== m.mine || dayKey(newer.createdAt) !== dayKey(m.createdAt);
        const dayBreak = !older || dayKey(older.createdAt) !== dayKey(m.createdAt);
        return (
          <div key={m.id} className={cx("flex flex-col", older && older.mine !== m.mine && "mt-[7px]")}>
            {dayBreak && (
              <div className="my-2.5 flex justify-center">
                <span className="vx-glass rounded-full px-2.5 py-[3px] text-[12px] font-medium text-text-secondary">{formatDate(m.createdAt, lang, { day: "numeric", month: "long" })}</span>
              </div>
            )}
            <Bubble
              msg={m}
              peerReadAt={chat.peerReadAt}
              tail={tail}
              nameOf={nameOf}
              author={chat.group && !m.mine && (!older || older.senderId !== m.senderId || dayBreak) ? nameOf(m.senderId) : null}
              actions={{
                onReply: actions.onReply,
                onMenu: actions.onMenu,
                selecting: !!actions.selection,
                selected: !!actions.selection?.has(m.id),
                onToggle: actions.onToggle,
                lifted: actions.menuId === m.id,
              }}
            />
          </div>
        );
      })}
      <div ref={top} className="flex justify-center py-2">
        {q.isFetchingNextPage && <Spinner />}
      </div>
    </div>
    <AnimatePresence>{away&&!preview&&!actions.selection&&<motion.button type="button" className="chat-latest" aria-label="К последним сообщениям"
      initial={{opacity:0,scale:.65}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.65}} transition={{duration:reduced?0:.18}}
      onPointerDown={e=>e.preventDefault()} onClick={()=>history.current?.scrollTo({top:0,behavior:reduced?"instant":"smooth"})}><RiArrowDownLine size={20}/></motion.button>}</AnimatePresence>
    </>
  );
}

function NoteCorner({collapse=false}:{collapse?:boolean}){
 return <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
  <path d={collapse?"M4 14h6v6M14 4v6h6":"M4 14v6h6M14 4h6v6"}/>
 </svg>
}

function MessageComposer({
  group,
  chatId,
  replyTo,
  onClearReply,
  nameOf,
  editing,
  onEditDone,
}: {
  group:boolean;
  chatId: string;
  replyTo: VibexMessageDto | null;
  onClearReply: () => void;
  nameOf: NameOf;
  /** Step 2.10: my text message being edited (the field holds its text; send saves it). */
  editing: VibexMessageDto | null;
  onEditDone: () => void;
}) {
  const t = useT();
  const ff = useFormFactor();
  const me = useVibexSelf()!;
  const send = useSendMessage(chatId);
  const pro=useVibexMe().data?.person.premium
  const [tasks,composeTasks]=useState(false)
  const [polling,setPolling]=useState(false)
  // Step 2.9: one button for voice and video circles (a tap switches; hold to record).
  const [recMode, setRecMode] = useState<RecordKind>("voice");
  const recControl = useRef<((kind: RecordKind) => void) | null>(null);
  const composer=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=composer.current,parent=el?.parentElement;
    if(!el||!parent)return;
    const measure=()=>parent.style.setProperty("--composer-height",el.offsetHeight+"px");
    const observer=new ResizeObserver(measure);
    measure();observer.observe(el);
    return ()=>{observer.disconnect();parent.style.removeProperty("--composer-height")}
  },[]);
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const [saved,saveDraft]=useDraft(me.id,chatId)
  const [text, setText] = useState(saved)
  const lastSignal=useRef(0)
  const signal=(active:boolean)=>{
    if(active?Date.now()-lastSignal.current<1750:!lastSignal.current)return
    lastSignal.current=active?Date.now():0
    void api.post("/api/vibex/chats/"+chatId+"/typing",{active}).catch(()=>{})
  }
  useEffect(()=>()=>signal(false),[chatId])
  const changeText=(value:string)=>{setText(value);if(!editing){saveDraft(value);signal(!!value.trim())}}
  const {draft:uploads,items:attachments,loading,stage}=useUploads(me.id,chatId)
  const locked=stage!=="idle"
  useEffect(()=>{if(!editing)setText(saved)},[saved])
  const past=useRef<string[]>([]),future=useRef<string[]>([])
  const [,refresh]=useState(0)
  function writeNote(next:string){
    if(next===text)return
    past.current.push(text)
    if(past.current.length>200)past.current.shift()
    future.current=[]
    changeText(next)
  }
  function travel(undo:boolean){
    const from=undo?past:future,to=undo?future:past
    const value=from.current.pop()
    if(value===undefined)return
    to.current.push(text)
    changeText(value)
    editor.current?.focus({preventScroll:true})
  }
  const camera=useRef<HTMLInputElement>(null),photos=useRef<HTMLInputElement>(null)
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const edit = useEditMessage(chatId);
  const draft = useRef("");
  // Step 2.10: editing puts the message's text in the field (and gives the draft back afterwards).
  useEffect(() => {
    if (editing) {
      draft.current = text;
      setText(editing.text);
      window.setTimeout(() => area.current?.focus(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);
  const stopEditing = (restore = true) => {
    onEditDone();
    setText(restore ? draft.current : "");
  };

  const mirror=useRef<HTMLDivElement>(null)
  const notes=useRef<HTMLDialogElement>(null)
  const editor=useRef<HTMLTextAreaElement>(null)
  const [expandable,expand]=useState(false)
  useLayoutEffect(()=>{
    const el=area.current,copy=mirror.current
    if(!el||!copy)return
    const measure=()=>{
      const h=copy.offsetHeight
      expand(h>2.5*parseFloat(getComputedStyle(el).lineHeight))
      el.style.height=Math.min(195,Math.max(40,(copy.nextElementSibling as HTMLElement).offsetHeight+18))+"px"
      if(el.scrollHeight>el.clientHeight&&document.activeElement===el&&el.selectionEnd===el.value.length)el.scrollTop=el.scrollHeight
    }
    measure()
    const ro=new ResizeObserver(measure)
    ro.observe(copy);ro.observe(copy.nextElementSibling!)
    return ()=>ro.disconnect()
  },[text,expandable,attachments.length])
  const reduced=useReducedMotion()
  const [fullNote,setFullNote]=useState(false)
  const noteDrag=useRef<number|null>(null)
  const transfer=(open:boolean)=>{
    const sheet=notes.current!,rect=composer.current!.getBoundingClientRect()
    if(sheet.getAnimations().some(a=>a.playState==="running")&&!open)sheet.getAnimations().forEach(a=>a.finish())
    const animate=(enter:boolean)=>{
      const dy=Math.max(0,rect.top-sheet.getBoundingClientRect().top)
      const small={transform:"translateY("+dy+"px) scale(.94)",opacity:.4}
      const large={transform:"translateY(0) scale(1)",opacity:1}
      return sheet.animate(enter?[small,large]:[large,small],{duration:reduced?0:enter?290:195,easing:"cubic-bezier(.2,.8,.22,1)"})
    }
    const from=open?area.current!:editor.current!,to=open?editor.current!:area.current!
    const {selectionStart,selectionEnd}=from
    const focus=()=>{
      to.focus({preventScroll:true})
      to.setSelectionRange(selectionStart,selectionEnd)
      if(selectionEnd===to.value.length)to.scrollTop=to.scrollHeight
    }
    if(open){setFullNote(false);past.current=[];future.current=[];refresh(x=>x+1);sheet.showModal();focus();animate(true)}
    else{
      const close=()=>{sheet.close();focus()}
      if(reduced)close()
      else animate(false).onfinish=close
    }
  }
  useEffect(()=>{
    const v=window.visualViewport
    const sync=()=>{
      if(notes.current){
        const h=v?.height??window.innerHeight, y=v?.offsetTop??0
        const inset=fullNote?0:Math.min(98,h*.18)
        notes.current.style.height=(h-inset)+"px"
        notes.current.style.top=(y+inset)+"px"
      }
    }
    sync()
    const viewport=v??window
    viewport.addEventListener("resize",sync)
    viewport.addEventListener("scroll",sync)
    return ()=>{viewport.removeEventListener("resize",sync);viewport.removeEventListener("scroll",sync)}
  },[fullNote])

  const track=useBroadcast(chatId)
  const [geo, setGeo] = useState(false)
  const [chooser, setChooser] = useState(false);
  const pickFiles=(e:React.ChangeEvent<HTMLInputElement>)=>{
    add(e.target.files)
    e.target.value=""
    area.current?.focus({preventScroll:true})
  }
  const add = (list: FileList | File[] | null) => {
    if(!list||send.isPending||loading||locked)return;
    if([...list,...attachments.map(a=>a.file)].reduce((s,f)=>s+f.size,0)>(pro?4:1)*1024**3){toast({title:"За раз можно загрузить до "+(pro?4:1)+" ГБ"});return}
    if(list.length+attachments.length>VIBEX_FILES_MAX)toast({title:"Можно прикрепить до "+VIBEX_FILES_MAX+" файлов"})
    for (const file of [...list].slice(0, Math.max(0, VIBEX_FILES_MAX - attachments.length))) {
      const bad = checkVibexFile(file, "message");
      if (bad) {
        toast({ title: bad==="attachment_too_large"?"Лимит загрузки — "+(pro?4:1)+" ГБ":t(`error.${bad}`), body: file.name, tone: "danger" });
        continue;
      }
      const mime = file.type || "";
      const kind = mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : "file";
      uploads.add(file,kind)
    }
  }
  const canSend=(!!text.trim()||attachments.length>0)&&!locked&&!loading&&!send.isPending
  const submit = async () => {
    if (editing) {
      const next = text.trim();
      if (!next) return;
      if (next === editing.text) return stopEditing();
      try {
        await edit.mutateAsync({ id: editing.id, text: next });
        stopEditing();
      } catch (e) {
        toast({ title: errorMessage(t, e), tone: "danger" });
      }
      return;
    }
    if (!canSend) return;
    if(attachments.length){
      if(attachments.some(a=>a.failed)){
        attachments.forEach(a=>{if(a.failed)uploads.retry(a.key)})
      }
      signal(false)
      uploads.queue(async fileIds=>{
        await send.mutateAsync({text,fileIds,...(replyTo?{replyToId:replyTo.id}:{})})
        saveDraft("")
        if(area.current){setText("");onClearReply()}
      })
      return
    }
    changeText("")
    onClearReply()
    try{await send.mutateAsync({text,fileIds:[],...(replyTo?{replyToId:replyTo.id}:{})})}
    catch(e){
      if(!area.current?.value)changeText(text)
      toast({title:errorMessage(t,e),tone:"danger"})
    }
    area.current?.focus()
  };

  /** A finished voice message / video circle: uploaded through the Vibex file store, then sent as one message. */
  const sendRecording = async (kind: RecordKind, rec: Recording) => {
    const dto = await filesApi.upload(rec.file, kind);
    await send.mutateAsync({ text: "", fileIds: [dto.id], kind, durationMs: rec.durationMs, ...(replyTo ? { replyToId: replyTo.id } : {}) });
    onClearReply();
  };
  const empty=!text.length&&!attachments.length

  return (
    <div ref={composer} className="match-composer shrink-0 px-2.5 pb-2 pt-1.5 sm:px-4">
      {!locked&&<Mentions field="chat" value={text} change={changeText} chatId={chatId}/>}
      {locked&&<div className="sending-status" role="status">
        {stage==="waiting"?<>Отправим после загрузки<button onClick={uploads.cancel}>Отменить</button></>:"Отправляем…"}
      </div>}
      {editing && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-surface px-3 py-1.5 shadow-tile" data-testid="composer-edit">
          <RiPencilLine className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 text-[13px]">
            <span className="block font-semibold text-primary">{t("vibex.msg.editing")}</span>
            <span className="line-clamp-1 text-text-secondary">{editing.text}</span>
          </span>
          <button type="button" onClick={() => stopEditing()} aria-label={t("common.cancel")} className="flex size-7 items-center justify-center rounded-full text-text-tertiary hover:bg-surface-hover" data-testid="composer-edit-cancel">
            <RiCloseLine className="size-4" />
          </button>
        </div>
      )}
      {replyTo && !editing && (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-surface px-3 py-1.5 shadow-tile" data-testid="composer-reply">
          <RiReplyLine className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 text-[13px]">
            <span className="block font-semibold text-primary">{replyTo.senderId === me.id ? t("vibex.chats.you") : nameOf(replyTo.senderId)}</span>
            <span className="line-clamp-1 text-text-secondary">
              {replyTo.kind === "voice" ? t("vibex.voice.message") : replyTo.kind === "circle" ? t("vibex.circle.message") : replyTo.text || t("vibex.chats.file")}
            </span>
          </span>
          <button type="button" onClick={onClearReply} aria-label={t("common.cancel")} className="flex size-7 items-center justify-center rounded-full text-text-tertiary hover:bg-surface-hover" data-testid="composer-reply-cancel">
            <RiCloseLine className="size-4" />
          </button>
        </div>
      )}
      {/* Update 2 · C7: a round attach button, the field (a pill that grows with the text), a round
          microphone / video circle button that becomes «send» once there is text. */}
      <div ref={setRow} data-expanded={!empty||undefined} data-tall={expandable||attachments.length>0||undefined} className="relative flex items-end gap-1.5" data-testid="composer-row">
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = "";
          }}
          data-testid="chat-file"
        />
        <input type="file" ref={photos} multiple hidden accept="image/*,video/*" onChange={pickFiles}/>
        <input type="file" ref={camera} hidden accept="image/*" capture="environment" onChange={pickFiles}/>
        {pro&&/^\/[\p{L}\d_-]*$/u.test(text)&&!editing&&!locked&&<Shortcuts filter={text.slice(1)} insert={value=>{changeText(value);area.current?.focus()}}/>}
        {pro&&tasks&&<TaskEditor close={()=>composeTasks(false)} send={async(text,tasks)=>{
         await send.mutateAsync({text,tasks,fileIds:[],replyToId:replyTo?.id})
         onClearReply()
        }}/>}
        {group&&polling&&<ChatPoll close={()=>setPolling(false)} send={async(text,poll)=>{
         await send.mutateAsync({text,poll,fileIds:[],replyToId:replyTo?.id})
         onClearReply()
        }}/>}
        {geo&&<LocationPicker track={track} key={chatId} close={()=>setGeo(false)} send={async location=>{
          const sent=await send.mutateAsync({text:location.label,location,fileIds:[],replyToId:replyTo?.id})
          onClearReply()
          return sent
        }}/>}
        <AnimatePresence>{chooser&&<motion.div className="draft-chooser" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}} transition={{duration:.13}}>
          <div className="draft-shield" onClick={()=>setChooser(false)}/>
          <motion.div role="menu" initial={{scale:.48,y:22}} animate={{scale:1,y:0}} exit={{scale:.76,y:8}} transition={reduced?{duration:0}:{type:"spring",stiffness:490,damping:31}}
           onPointerDown={e=>e.preventDefault()} onClick={()=>setChooser(false)} onKeyDown={e=>{if(e.key==="Escape")setChooser(false)}}>
           <button onClick={()=>camera.current?.click()}><RiCameraLine/>Камера</button>
           <button onClick={()=>photos.current?.click()}><RiImageLine/>Фото или видео</button>
           <button onClick={()=>input.current?.click()}><RiFileLine/>Файлы</button>
           <button onClick={()=>setGeo(true)}><RiMapPin2Line/>Геопозиция</button>
           <button onClick={()=>transfer(true)}><RiFileTextLine/>Блокнот</button>
           {pro&&<button onClick={()=>composeTasks(true)}><RiListRadio/>Список задач</button>}
           {group&&<button onClick={()=>setPolling(true)}><RiListRadio/>Опрос</button>}
          </motion.div>
        </motion.div>}</AnimatePresence>
        <button type="button" aria-expanded={chooser} aria-haspopup="menu"
          onPointerDown={e=>e.preventDefault()} onClick={() => setChooser(x=>!x)}
          disabled={!!editing || send.isPending || locked || loading || attachments.length >= VIBEX_FILES_MAX}
          aria-label={t("vibex.chat.attach")}
          title={t("vibex.chat.attach")}
          className="vx-glass-strong flex size-10 shrink-0 items-center justify-center rounded-full text-text-secondary transition-transform active:scale-95 disabled:opacity-40"
          data-testid="chat-attach"
        >
          <RiAddLine className="size-6" />
        </button>
        <div className="vx-glass-strong flex min-h-10 min-w-0 flex-1 items-end rounded-[20px] px-3.5" data-testid="composer-field" onPointerDown={e=>{if((e.target as Element).closest("button"))return;const field=e.currentTarget;field.classList.add("pressed");setTimeout(()=>field.classList.remove("pressed"),185)}} data-long={expandable||attachments.length>0||undefined}>
        <DraftMedia items={attachments} remove={uploads.remove} retry={uploads.retry} locked={stage==="sending"}/>
        <div className="draft-text">
        <div aria-hidden ref={mirror} className="line-copy">{text+"\u200b"}</div>
        <div aria-hidden className="line-copy actual">{text+"\u200b"}</div>
        {!locked&&(expandable||attachments.length>0)&&<button type="button" className="expand-note" aria-label="Развернуть сообщение" onPointerDown={e=>e.preventDefault()} onClick={()=>transfer(true)}><NoteCorner/></button>}
        <textarea
          data-mention="chat" ref={area} readOnly={locked&&!editing} onPaste={e=>{if(!editing&&e.clipboardData.files.length){e.preventDefault();add(e.clipboardData.files)}}} onBlur={()=>signal(false)}
          rows={1}
          value={text}
          maxLength={VIBEX_MESSAGE_MAX}
          onChange={(e) => changeText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && editing) stopEditing();
            if (e.key === "Enter" && !e.shiftKey && ff === "desktop" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={t("vibex.chat.placeholder")}
          className="max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-[9px] text-[16px] leading-[1.35] outline-none placeholder:text-text-tertiary"
          enterKeyHint={ff === "desktop" ? "send" : "enter"}
          data-testid="chat-input"
        />
        </div>
        </div>
        <dialog ref={notes} data-gesture-owner className="match-note" aria-label="Блокнот" onCancel={e=>{e.preventDefault();transfer(false)}}
          data-full={fullNote}>
          <button type="button" className="note-grip" aria-expanded={fullNote} aria-label={fullNote?"Уменьшить блокнот":"На весь экран"}
            onPointerDown={e=>{
              e.preventDefault()
              noteDrag.current=e.clientY
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerCancel={()=>{noteDrag.current=null}}
            onPointerUp={e=>{
              if(noteDrag.current===null)return
              const delta=e.clientY-noteDrag.current
              noteDrag.current=null
              if(Math.abs(delta)>16)setFullNote(delta<0)
              else if(Math.abs(delta)<6)setFullNote(!fullNote)
            }}
            onClick={e=>{if(!e.detail)setFullNote(!fullNote)}}><span/></button>
          <div className="note-bar" onPointerDown={e=>e.preventDefault()}>
            <button type="button" aria-label="Свернуть сообщение" onClick={()=>transfer(false)}><RiCloseLine/></button>
            {[true,false].map(undo=><button key={String(undo)} type="button" aria-label={undo?"Отменить действие":"Вернуть действие"} disabled={!(undo?past:future).current.length} onClick={()=>travel(undo)}>
              <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{transform:undo?"":"scaleX(-1)"}}><path d="M9 4 3 10l6 6M3 10h11c8 0 9 10 0 10h-2"/></svg>
            </button>)}
          </div>
          <Mentions field="note" value={text} change={writeNote} chatId={chatId}/><textarea data-mention="note" ref={editor} aria-label="Текст сообщения" maxLength={VIBEX_MESSAGE_MAX} value={text} onChange={e=>writeNote(e.target.value)} placeholder="Сообщение"
           onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="z"){e.preventDefault();travel(!e.shiftKey)}}}/>
          <button type="button" className="note-submit" aria-label={editing?"Сохранить":"Отправить"} disabled={editing?!text.trim()||edit.isPending:!canSend} onClick={()=>{notes.current?.close();void submit()}}>{editing?<RiCheckLine/>:<SendArrow/>}</button>
        </dialog>
        {editing ? (
          <motion.button
            type="button"
            onClick={() => void submit()}
            disabled={!text.trim() || edit.isPending}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-opacity disabled:opacity-35"
            whileTap={{ scale: 0.9 }}
            aria-label={t("common.save")}
            data-testid="chat-edit-save"
          >
            {edit.isPending ? <Spinner size={16} /> : <RiCheckLine className="size-[18px]" />}
          </motion.button>
        ) : empty ? (
          <RecordButton mode={recMode} onMode={setRecMode} onRecorded={sendRecording} barHost={row} control={recControl} />
        ) : (
          <motion.button
            type="button"
            onPointerDown={e=>e.preventDefault()} onClick={submit}
            disabled={!canSend}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-[0_6px_16px_-6px_rgba(108,92,255,0.65)] transition-opacity disabled:opacity-35"
            initial={{ scale: reduced?1:.64, opacity: 0.55 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{type:"spring",stiffness:545,damping:19}}
            whileTap={{ scale: 0.9 }}
            aria-label={t("vibex.chat.send")}
            data-testid="chat-send"
          >
            {locked||send.isPending ? <Spinner size={16} /> : <SendArrow/>}
          </motion.button>
        )}
      </div>
    </div>
  );
}

export function Conversation({ chatId, onBack }: { chatId: string; onBack?: () => void }) {
  const t = useT();
  const chat = useChat(chatId);
  const push = useVibex((s) => s.push);
  const [replyTo, setReplyTo] = useState<VibexMessageDto | null>(null);
  const [call, setCall] = useState<CallKind | null>(null);
  const [info, setInfo] = useState(false);
  useEffect(() => markVisible(chatId), [chatId]);
  if (!chat.data||chat.isError&&[403,404].includes((chat.error as any)?.status)) {
    return (
      <div className="flex flex-1 items-center justify-center text-text-tertiary">
        {chat.isError ? <button onClick={onBack}>{t("vibex.chat.unavailable")} · Назад</button> : <Spinner />}
      </div>
    );
  }
  const c = chat.data;
  return <ConversationView c={c} chatId={chatId} onBack={onBack} replyTo={replyTo} setReplyTo={setReplyTo} call={call} setCall={setCall} info={info} setInfo={setInfo} push={push} />;
}

function ConversationView({
  c,
  chatId,
  onBack,
  replyTo,
  setReplyTo,
  call,
  setCall,
  info,
  setInfo,
  push,
}: {
  c: VibexChatDto;
  chatId: string;
  onBack?: () => void;
  replyTo: VibexMessageDto | null;
  setReplyTo: (m: VibexMessageDto | null) => void;
  call: CallKind | null;
  setCall: (k: CallKind | null) => void;
  info: boolean;
  setInfo: (v: boolean) => void;
  push: (p: { kind: "person"; id: string }) => void;
}) {
  const t = useT();
  const nameOf = useNameOf(c);
  const myId=useVibexSelf()?.id
  const restricted=c.group?.restricted?.includes(myId||"");
  // Step 2.10: message actions, multi-select, editing, forwarding.
  const [menu, setMenu] = useState<MessageMenuState | null>(null);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [editing, setEditing] = useState<VibexMessageDto | null>(null);
  const [forwarding, setForwarding] = useState<string[] | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [items, setItems] = useState<VibexMessageDto[]>([]);
  const toggle = useCallback(
    (m: VibexMessageDto) =>
      setSelection((sel) => {
        const next = new Set(sel ?? []);
        if (next.has(m.id)) next.delete(m.id);
        else next.add(m.id);
        return next;
      }),
    [],
  );
  const listActions: ListActions = {
    onReply: (m) => {
      setEditing(null);
      setReplyTo(m);
    },
    onMenu: (m, el, deleting) => setMenu({ msg: m, anchor: el.getBoundingClientRect(), element:el, deleting }),
    selection,
    onToggle: toggle,
    menuId: menu?.msg.id ?? null,
    onItems: setItems,
  };
  // Update 2 · C1: going to a message (a pin, a search result, an info tab item) loads older pages
  // until it is there (bounded), scrolls it to the middle and highlights it briefly.
  const history = useMessages(chatId);
  const latest=c.lastMessage?.id
  useEffect(()=>{
    if(latest!==history.data?.pages[0]?.items[0]?.id)void history.refetch()
  },[latest])
  const jumping = useRef(0);
  const jump = async (id: string) => {
    const run = ++jumping.current;
    const find = () => host?.querySelector<HTMLElement>(`[data-message-id="${id}"]`) ?? null;
    let el = find();
    for (let i = 0; !el && i < 40 && run === jumping.current; i++) {
      if (!history.hasNextPage) break;
      const r = await history.fetchNextPage();
      if (!r.hasNextPage && !r.data?.pages.some((p) => p.items.some((m) => m.id === id))) break;
      await new Promise((ok) => requestAnimationFrame(() => ok(null)));
      el = find();
    }
    if (run !== jumping.current) return;
    el = find();
    if (!el) {
      toast({ title: t("vibex.pins.notLoaded") });
      return;
    }
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.animate([{ backgroundColor: "rgba(127,114,255,0.22)" }, { backgroundColor: "rgba(127,114,255,0.22)", offset: 0.4 }, { backgroundColor: "transparent" }], { duration: 1500 });
    el.setAttribute("data-jumped", "");
    window.setTimeout(() => el?.removeAttribute("data-jumped"), 1600);
  };
  const [chatInfo, setChatInfo] = useState(false);
  const closeChat = useVibex((s) => s.openChat);
  const selected = selection ? items.filter((m) => selection.has(m.id)) : [];
  // Update 3 · C1 (SR2488): on phones the header and the pins float over the history, which scrolls under
  // them (a soft fade keeps them readable); the history starts below them (--chat-top).
  const floating = useFormFactor() === "mobile";
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = top.current;
    const r = root.current;
    if (!el || !r) return;
    const set = () => r.style.setProperty("--chat-top", floating ? `${Math.round(el.getBoundingClientRect().height)}px` : "0px");
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [floating]);
  const [search,searchFor]=useState<string|null>(null)
  const [index,pick]=useState(0)
  const hits=search?.trim()?history.data?.pages.flatMap(p=>p.items).filter(m=>m.text?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))??[]:[]
  const hit=hits[index]?.id
  useEffect(()=>{
    if(!hit)return
    const timer=setTimeout(()=>void jump(hit),180)
    return ()=>clearTimeout(timer)
  },[hit])
  const wallpaper=useWallpaper(c);
  const head = (
    <>
      {search!==null?<motion.div initial={{scale:.88,opacity:0}} animate={{scale:1,opacity:1}} className="pointer-events-auto flex items-center gap-2 px-3 py-1.5" data-testid="quick-search">
        <label className="vx-glass-strong flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full px-3 shadow-tile">
         <RiSearchLine className="size-5 shrink-0 text-text-secondary"/>
         <input autoFocus type="search" className="min-w-0 flex-1 outline-none" placeholder="Искать в чате" value={search} onChange={e=>{searchFor(e.target.value);pick(0)}} onKeyDown={e=>{if(e.key==="Escape")searchFor(null);if(e.key==="Enter"&&hits.length)pick((index+1)%hits.length)}}/>
         {search&&<span className="text-sm text-text-secondary">{hits.length?(index+1)+"/"+hits.length:"0"}</span>}
        </label>
        {hits.length>1&&<><button className="vx-glass-strong size-10 rounded-full" aria-label="Предыдущее совпадение" onClick={()=>pick((index+1)%hits.length)}>↑</button><button className="vx-glass-strong size-10 rounded-full" aria-label="Следующее совпадение" onClick={()=>pick((index+hits.length-1)%hits.length)}>↓</button></>}
        <button className="vx-glass-strong grid size-11 place-items-center rounded-full shadow-tile" aria-label="Закрыть поиск" onClick={()=>searchFor(null)}><RiCloseLine/></button>
      </motion.div>:<ChatHeader onSearch={()=>{searchFor("");pick(0)}} chat={c} onBack={onBack} floating={floating} onInfo={() => (c.group ? setInfo(true) : setChatInfo(true))} onProfile={() => c.peer && push({ kind: "person", id: c.peer.id })} />}
      <ChatTopPanel chat={c} onJump={(id) => void jump(id)} nameOf={nameOf} />
    </>
  );
  return (
    <ReplyJump.Provider value={jump}><div ref={root} className="relative flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="conversation" data-chat-id={chatId} data-floating-head={floating || undefined}>
      {floating ? (
        <> <div className="chat-frost" aria-hidden/>
        <div ref={top} className="vx-chat-top pointer-events-none absolute inset-x-0 top-0 z-[6] pb-2" data-testid="chat-top">
          {head}
        </div></>
      ) : (
        <div ref={top} className="shrink-0 border-b border-border" data-testid="chat-top">
          {head}
        </div>
      )}
      <div {...wallpaper} ref={setHost} className="relative flex min-h-0 flex-1 flex-col bg-surface-secondary/50">
        <Messages chat={c} actions={listActions} />
        {selection ? (
          <SelectionBar chat={c} selected={selected} onClose={() => setSelection(null)} onForward={(ids) => setForwarding(ids)} />
        ) : c.blocked ? <div role="status" className="px-4 py-5 text-center text-sm text-text-secondary">Отправка сообщений недоступна</div> : restricted ? <div className="bg-surface px-4 py-5 text-center text-sm text-text-secondary">Вы можете только читать сообщения</div> : (
          <MessageComposer group={c.kind==="group"}
            chatId={chatId}
            key={chatId}
            replyTo={replyTo}
            onClearReply={() => setReplyTo(null)}
            nameOf={nameOf}
            editing={editing}
            onEditDone={() => setEditing(null)}
          />
        )}
        <MessageMenu
          chat={c}
          state={menu}
          host={host}
          onClose={() => setMenu(null)}
          onReply={(m) => (setEditing(null), setReplyTo(m))}
          onEdit={(m) => (setReplyTo(null), setEditing(m))}
          onSelect={(m) => setSelection(new Set([m.id]))}
          onForward={setForwarding}
        />
      </div>
      <ForwardSheet ids={forwarding} onClose={() => setForwarding(null)} onDone={() => setSelection(null)} />
      {c.peer && <CallSheet kind={call} peer={c.peer} onClose={() => setCall(null)} />}
      {c.group && <GroupInfoSheet key={c.id} onSearch={()=>{setInfo(false);searchFor("");pick(0)}} chat={c} open={info} onClose={() => setInfo(false)} />}
      <AnimatePresence>
        {chatInfo && c.peer && (
          <ChatInfo
            chat={c}
            onClose={() => setChatInfo(false)}
            onJump={(id) => void jump(id)}
            onCall={(k) => setCall(k)}
            onProfile={() => {
              setChatInfo(false);
              push({ kind: "person", id: c.peer!.id });
            }}
            onDeleted={() => {
              setChatInfo(false);
              if (onBack) onBack();
              else closeChat(null);
            }}
          />
        )}
      </AnimatePresence>
    </div></ReplyJump.Provider>
  );
}
