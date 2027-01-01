
import {ReceivePoint} from "./maps"
import {InterestHost,MatchList} from "./matches"
import {GiftHost} from "./subscriptions"
import {ApplyIcon} from "./icon-choice"
import {MyBots} from "./bots"
import {toast} from "@/ui/overlays"
import {vk} from "./data"
import {Approval} from "./match-bot"
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ReacceptForm } from "@/os/legal-reaccept";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/query";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useTransform } from "motion/react";
import {
  RiAddLine,RiCloseLine,
  RiArrowLeftLine,
  RiChat3Fill,
  RiChat3Line,
  RiHome5Fill,
  RiHome5Line,
  RiNotification3Fill,
  RiNotification3Line,
  RiSearchFill,
  RiSearchLine,
  RiUser3Fill,
  RiUser3Line,
} from "@remixicon/react";
import { VibexAvatar as Avatar, VibexGlyph } from "@/brand/brand";
import { cx } from "@/lib/cx";
import { useNetworkTrouble } from "@/lib/network-status";
import { useFormFactor } from "@/lib/form-factor";
import { useT, type MessageKey } from "@/lib/i18n";
import { Button, IconButton, Spinner } from "@/ui/controls";
import { WindowHeader, useWindow } from "@/os/window-context";
import { Conversation } from "./chats";
import { ChatsEditButton, ChatsPane } from "./chat-home";
import { NewChatFab } from "./groups";
import { CommentsScreen } from "./comments";
import { FeedEmpty, ComposerPrompt, PostComposer, PostList } from "./posts";
import { HistoryScreen, PostPage } from "./people";
import { SearchScreen } from "./search-tab";
import { ActivityScreen } from "./activity-tab";
import { MePage, PersonPage } from "./profile";
import { VibexSettingsScreen } from "./settings";
import { useEdgeSwipe } from "@/ui/edge-swipe";
import { mayStart } from "@/os/gesture-priority";
import { ShareSheet } from "./share-sheet";
import { DRAWER_WIDTH, SidebarPanel } from "./sidebar";
import { PushDrawer } from "@/ui/push-drawer";
import { VibexAuthScreen } from "./auth-screen";
import { PROFILES_KEY, useVibexProfiles, useVibexSession, vibexAuth } from "./vibex-session";
import {CreatorStudio} from './creator-studio'
import {PremiumPage} from './premium'
import {openDirect, personByHandle, useActivityCount, useChats, useFeed, useFollow, useSuggested, useUpdateSettings, useVibexMe } from "./data";
import { VibexHeader, VibexSearchButton, VibexTitle } from "./header";
import { VibexTabBar } from "./tabbar";
import { PublicationViewerHost } from "./publications";
import type { VibexFeedMode, VibexPersonDto } from "@voidex/shared";
import { VibexStoreContext, createVibexStore, useVibex, useVibexStore, type VibexPage, type VibexSection } from "./store";


const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Vibex — messenger and feed of VOIDEX, in the Voyzen layout. Update 6: Vibex has its own sign-in
 * (VoidOps address + Vibex password) and keeps several profiles; switching them never touches VOIDEX.
 */
export function VibexApp() {
  const t = useT();
  // The list of signed-in profiles, the active one and the live events are kept by the shell (live.ts).
  const profiles = useVibexProfiles();
  const active = useVibexSession((s) => s.active);
  const adding = useVibexSession((s) => s.adding);
  const list = profiles.data;
  if (!list) {
    return (
      <div className="vx-app-bg flex flex-1 items-center justify-center" data-testid="vibex-app-loading">
        {profiles.error ? <Button variant="secondary" onClick={() => void profiles.refetch()}>{t("common.retry")}</Button> : <Spinner size={24} />}
      </div>
    );
  }
  if (!active || adding || !list.some((p) => p.sessionId === active)) {
    return <VibexAuthScreen onCancel={adding && active ? () => useVibexSession.getState().setAdding(false) : undefined} />;
  }
  // Update 7: a new version of the Vibex documents waits for this profile: accepted with its Vibex password.
  const shown = list.find((p) => p.sessionId === active)!;
  if (shown.legalPending?.length) {
    return (
      <div className="vx-app-bg flex min-h-0 flex-1 justify-center overflow-y-auto" data-testid="vibex-reaccept">
        <ReacceptForm
          scope="vibex"
          pendingPath="/api/vibex/auth/legal/pending"
          pendingBody={{ sessionId: active }}
          onAccept={(password, consents) => api.post("/api/vibex/auth/legal/accept", { sessionId: active, password, consents })}
          onDecline={() => api.post("/api/vibex/auth/legal/decline", { sessionId: active }).then(() => vibexAuth.signOut(active))}
          onDone={() => queryClient.invalidateQueries({ queryKey: PROFILES_KEY })}
        />
      </div>
    );
  }
  // Keyed by the profile: a switch starts Vibex's screens afresh, nothing of the previous profile stays.
  return <VibexProfileApp key={active} />;
}

function VibexProfileApp() {
  const [store] = useState(createVibexStore);
  return (
    <VibexStoreContext.Provider value={store}>
      <VibexShell />
    </VibexStoreContext.Provider>
  );
}

function VibexShell() {
  const ff = useFormFactor();
  const win = useWindow();
  const store = useVibexStore();

  const chats=useChats().data
  const notifications=useVibexMe().data?.settings.notifications.messages
  const previous=useRef<Map<string,string>|null>(null)
  useEffect(()=>{
    if(!chats)return
    const old=previous.current
    previous.current=new Map(chats.map(c=>[c.id,c.lastMessageAt]))
    if(!old||!notifications)return
    const fresh=chats.find(c=>c.group&&!c.muted&&c.unread&&c.lastMessage&&!c.lastMessage.mine&&old.get(c.id)!==c.lastMessageAt&&store.getState().chatId!==c.id)
    if(fresh)toast({title:fresh.group!.title+" · Новое сообщение"})
  },[chats,notifications])
  useEffect(()=>{
    const invite=new URLSearchParams(location.search).get("join")
    if(!invite)return
    window.history.replaceState(null,"",location.pathname)
    if(!confirm("Вступить в беседу Match по приглашению?"))return
    void api.post<{id:string}|{pending:true}>("/api/vibex/groups/join",{invite}).then(c=>{
      if("pending" in c)return toast({title:"Заявка на вступление отправлена"})
      queryClient.setQueryData(vk.chat(c.id),c)
      void queryClient.invalidateQueries({queryKey:vk.chats})
      store.getState().openChat(c.id)
    }).catch(()=>toast({title:"Ссылка недействительна или доступ ограничен",tone:"danger"}))
  },[store])
  // Deep links: notifications / banners → a chat, a post (or its comments), a person; shared links → the post.
  useEffect(() => {
    const { chatId, postId, userId, comments } = win.params;
    const s = store.getState();
    if (location.pathname.startsWith("/u/")) {
      void personByHandle(decodeURIComponent(location.pathname.slice(3))).then(async person=>person.bot?s.openChat((await openDirect(person.id)).id):s.push({kind:"person",id:person.id})).catch(()=>{})
    } else if (typeof chatId === "string") s.openChat(chatId);
    else if (typeof postId === "string") {
      s.push({ kind: "post", id: postId });
      if (typeof comments === "string") s.openComments(postId);
    } else if (typeof userId === "string") s.push({ kind: "person", id: userId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.paramsVersion]);

  return (
    <div className="vx-app-bg relative flex min-h-0 flex-1 overflow-hidden" data-testid="vibex-app">
      <ReceivePoint chats={chats} open={id=>store.getState().openChat(id)}/>
      {ff === "desktop" ? <DesktopVibex /> : <MobileVibex />}
      <PublicationViewerHost />
      <CommentsScreen />
      <Approval/>
      <ApplyIcon/><InterestHost/><GiftHost/><MyBots/><PostComposer /><CreatorStudio/><PremiumPage/>
      <ShareSheet />
    </div>
  );
}

/** Update 6 · D3: sections without a title in their header (the tab bar / menu already says where you are). */
const UNTITLED = new Set<VibexSection>(["feed", "people", "me"]);

const SECTION_TITLE: Record<VibexSection, MessageKey> = {
  feed: "vibex.nav.home",
  people: "vibex.nav.search",
  activity: "vibex.nav.activity",
  chats: "vibex.nav.messages",
  history: "vibex.nav.history",
  bookmarks: "vibex.nav.bookmarks",
  settings: "vibex.nav.settings",
  me: "vibex.nav.profile",
};

/** Step 2.15: «Рекомендации» or «Подписки» for Главная, kept in the account's Vibex settings. */
function useFeedMode(): [VibexFeedMode, (m: VibexFeedMode) => void] {
  const raw = useVibexMe().data?.settings.feed?.mode;
  const mode: VibexFeedMode = raw === "following" ? "following" : "recommended";
  const update = useUpdateSettings();
  return [mode, (m) => m !== mode && update.mutate({ feed: { mode: m } })];
}

/** Step 2.15: Главная's two tabs (posts only), a segmented switch with one sliding pill. */
function FeedModeSwitch({ className }: { className?: string }) {
  const t = useT();
  const [mode, setMode] = useFeedMode();
  const modes = [
    { key: "recommended" as const, label: t("vibex.feed.modeRecommended") },
    { key: "following" as const, label: t("vibex.feed.modeFollowing") },
  ];
  return (
    <div role="tablist" aria-label={t("vibex.feed.mode")} className={cx("vx-feed-switch relative grid h-10 rounded-full p-1", className)} data-testid="feed-mode" data-mode={mode}>
      {modes.map((m) => {
        const on = m.key === mode;
        return (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => setMode(m.key)}
            className={cx("relative z-[1] rounded-full text-[14px] font-semibold transition-colors", on ? "text-text" : "text-text-secondary")}
            data-testid={`feed-mode-${m.key}`}
          >
            {on && <motion.span layoutId="vx-feed-mode" className="vx-feed-switch-pill absolute inset-0 -z-[1] rounded-full" transition={{ type: "spring", stiffness: 480, damping: 38 }} />}
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

/** Главная: posts only (publications live in profiles). «Подписки» shows only the people I follow. */
function Feed({ switcher = true }: { switcher?: boolean }) {
  const [mode,setMode] = useFeedMode();
  const feed = useFeed(mode);
  const container=useRef<HTMLDivElement>(null);
  const [pull,height]=useState(0);
  const [loading,busy]=useState(false);
  useEffect(()=>{
    const el=container.current?.closest<HTMLElement>(".scroll-area");
    if(!el||loading)return;
    let start:{x:number;y:number;top:boolean}|null=null, axis="",distance=0;
    const cancel=()=>{start=null;axis="";height(0);distance=0};
    const down=(e:TouchEvent)=>{
      cancel();
      if(e.touches.length!==1||(e.target as HTMLElement).closest('[data-gesture-owner],input,textarea,video,.overflow-x-auto'))return;
      const t=e.touches[0];
      start={x:t.clientX,y:t.clientY,top:el.scrollTop<=1}
    };
    const move=(e:TouchEvent)=>{
      if(!start||e.touches.length!==1)return cancel();
      const dx=e.touches[0].clientX-start.x,dy=e.touches[0].clientY-start.y;
      if(!axis&&Math.max(Math.abs(dx),Math.abs(dy))>7)
        axis=Math.abs(dx)>Math.abs(dy)*1.5?"x":start.top&&dy>Math.abs(dx)*1.5?"pull":"scroll";
      if(axis==="pull"){
        if(e.cancelable)e.preventDefault();
        distance=Math.min(76,Math.max(0,dy*.54));height(distance)
      }
    };
    const up=(e:TouchEvent)=>{
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.x;
      if(axis==="x"&&Math.abs(dx)>62&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.y)*1.4){
        const next=dx<0?"following":"recommended";
        if(next!==mode){setMode(next);el.scrollTop=0}
      }
      if(axis==="pull"&&distance>=52){
        busy(true);
        void Promise.all([feed.refetch(),new Promise(r=>setTimeout(r,400))]).finally(()=>busy(false))
      }
      cancel()
    };
    el.addEventListener("touchstart",down,{passive:true});
    el.addEventListener("touchmove",move,{passive:false});
    el.addEventListener("touchend",up);
    el.addEventListener("touchcancel",cancel);
    return ()=>{el.removeEventListener("touchstart",down);el.removeEventListener("touchmove",move);el.removeEventListener("touchend",up);el.removeEventListener("touchcancel",cancel)}
  },[mode,loading,feed.refetch]);
  return (
    <div ref={container} className="relative flex flex-col gap-3" data-testid="vibex-feed" data-mode={mode} style={{paddingTop:loading?48:pull,transition:pull?"none":"padding .25s"}}>
      {(loading||pull>0)&&<div className="absolute inset-x-0 top-0 grid place-items-center overflow-hidden text-sm text-primary" style={{height:loading?48:pull}}><svg aria-label="Обновление ленты" viewBox="0 0 28 28" width="25" height="25" className={loading?"animate-spin":""} style={{transform:loading?undefined:"rotate("+pull*5+"deg)",opacity:loading?1:Math.min(1,pull/52)}}>{Array.from({length:10},(_,i)=><path key={i} d="M14 3V8" stroke="#84858e" strokeWidth="3" strokeLinecap="round" transform={"rotate("+i*36+" 14 14)"} opacity={.16+.09*i}/>)}</svg></div>}
      {switcher && <div className="flex items-center justify-center gap-2"><FeedModeSwitch className="min-w-0 flex-1 max-w-[320px]" /><FeedInterests/></div>}
      <ComposerPrompt />
      {mode==="recommended"&&<MatchList feed/>}
      <PostList key={mode} query={feed} empty={mode === "following" ? <FollowingEmpty /> : <FeedEmpty />} />
    </div>
  );
}

/**
 * «Подписки» with nobody followed (or nothing posted by them yet). Step 2.16:
 * never an empty screen: people to follow, each with «Подписаться». Someone
 * just followed leaves the list at once and is not suggested again.
 */
function FollowingEmpty() {
  const t = useT();
  const people = useSuggested();
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  const list = (people.data ?? []).filter((p) => !gone.has(p.id));
  return (
    <div className="flex flex-col items-center gap-2 px-4 pb-10 pt-8 text-center" data-testid="feed-following-empty">
      <p className="text-[16px] font-semibold text-text">{t("vibex.feed.followingEmpty")}</p>
      <p className="max-w-[320px] text-[14px] text-text-secondary">{t("vibex.feed.suggestHint")}</p>
      {list.length > 0 && (
        <div className="mt-4 w-full max-w-[480px] overflow-hidden rounded-[22px] bg-surface text-left shadow-[0_1px_2px_rgba(20,20,40,0.05)]" data-testid="feed-suggested">
          {list.map((p) => (
            <SuggestedPerson key={p.id} person={p} onFollowed={() => setGone((g) => new Set(g).add(p.id))} />
          ))}
        </div>
      )}
    </div>
  );
}

function SuggestedPerson({ person, onFollowed }: { person: VibexPersonDto; onFollowed: () => void }) {
  const t = useT();
  const push = useVibex((s) => s.push);
  const follow = useFollow(person.id);
  return (
    <div className="flex items-center gap-3 px-3.5 py-2.5 [&+&]:border-t [&+&]:border-border" data-testid="feed-suggested-person" data-person={person.id}>
      <button type="button" onClick={() => push({ kind: "person", id: person.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Avatar name={person.name} userId={person.id} version={person.avatarVersion} size={44} />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-text">{person.name}</span>
          <span className="block truncate text-[13px] text-text-secondary">{person.address}</span>
        </span>
      </button>
      <button
        type="button"
        disabled={follow.isPending}
        onClick={() => follow.mutate(true, { onSuccess: onFollowed })}
        className="h-9 shrink-0 rounded-full bg-primary px-4 text-[14px] font-semibold text-white transition active:scale-95 disabled:opacity-60"
        data-testid="feed-suggested-follow"
      >
        {t("vibex.profile.follow")}
      </button>
    </div>
  );
}

/**
 * Step 2.13: the feed's top bar (title and the mode switch) slides away while
 * scrolling down and comes back as soon as the scroll turns up (not only at
 * the top): transform and a slight fade, no layout change.
 */
function useHideOnScroll(scroller: React.RefObject<HTMLElement | null>, height: number, enabled: boolean) {
  const y = useMotionValue(0);
  const opacity = useTransform(y, [-height, 0], [0.4, 1]);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !enabled) {
      y.set(0);
      return;
    }
    let last = el.scrollTop;
    let hidden = false;
    let travel = 0;
    const show = (v: boolean) => {
      if (hidden === !v) return;
      hidden = !v;
      void animate(y, v ? 0 : -height, {
        type: "spring",
        stiffness: 420,
        damping: 40,
      });
    };
    const onScroll = () => {
      const top = el.scrollTop;
      const d = top - last;
      last = top;
      if (top <= 8) {
        travel = 0;
        return show(true);
      }
      // A little travel in one direction before it reacts (no flicker on tiny moves).
      travel = Math.sign(d) === Math.sign(travel) ? travel + d : d;
      if (travel > 14 && top > height) show(false);
      else if (travel < -10) show(true);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scroller, height, enabled, y]);
  return { y, opacity };
}


function SectionBody({ section }: { section: VibexSection }) {
  switch (section) {
    case "feed":
      return <Feed />;
    case "people":
      // Step 2.10: the Search tab (accounts, posts, the grid of public photos and videos).
      return <SearchScreen />;
    case "activity":
      return <ActivityScreen />;
    case "history":
    case "bookmarks":
      return <HistoryScreen />;
    case "settings":
      return <VibexSettingsScreen />;
    case "me":
      return <MePage />;
    default:
      return null;
  }
}

function PageBody({ page }: { page: VibexPage }) {
  if (page.kind === "person") return <PersonPage id={page.id} />;
  if (page.kind === "post") return <PostPage id={page.id} />;
  return null;
}

function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[640px] px-3 pb-24 pt-3 sm:px-4">{children}</div>;
}

/** Voyzen's round "new post" button. */
function NewPostFab({ className }: { className?: string }) {
  const t = useT();
  const compose = useVibex((s) => s.compose);
  return (
    <motion.button
      type="button"
      onClick={() => compose(true)}
      className={cx("absolute z-10 flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-float", className)}
      whileTap={{ scale: 0.94 }}
      aria-label={t("vibex.newPost")}
      title={t("vibex.newPost")}
      data-testid="vibex-new-post"
    >
      <RiAddLine className="size-7" />
    </motion.button>
  );
}

// ---------------------------------------------------------------- desktop

function DesktopVibex() {
  const ui=useVibexStore()
  const t = useT();
  const trouble = useNetworkTrouble();
  const section = useVibex((s) => s.section);
  const stack = useVibex((s) => s.stack);
  const back = useVibex((s) => s.back);
  const chatId = useVibex((s) => s.chatId);
  const chatEditing = useVibex((s) => s.chatEditing && s.section === "chats");
  // Step 2.5.1: a narrow window collapses the rail to icons by itself; the toggle still wins.
  const [manual, setManual] = useState<boolean | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  const [hostWidth, setHostWidth] = useState(1100);
  useEffect(() => {
    if (!host) return;
    const ro = new ResizeObserver(() => {
      setNarrow(host.clientWidth < 860);
      setHostWidth(host.clientWidth);
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, [host]);
  // Step 2.9: the chat list column is 300–360 px (by the window's width); the conversation takes the rest.
  const listWidth = Math.round(Math.max(300, Math.min(360, hostWidth * 0.3)));
  const collapsed = manual ?? narrow;
  const page = stack.at(-1);

  return (
    <>
      <span ref={(el) => setHost(el?.parentElement ?? null)} className="hidden" aria-hidden />
      <SidebarPanel variant="rail" collapsed={collapsed} onToggle={() => setManual(!collapsed)} />

      {section === "chats" && !page ? (
        <div className="flex min-w-0 flex-1">
          {/* Step 2.10: the column is a plain surface, so the chat cards take the secondary tone on it. */}
          <section className="relative flex shrink-0 flex-col border-r bg-surface" style={{ width: listWidth }} data-testid="vibex-chat-column">
            <ChatsPane
              header={(stories) => (
                <WindowHeader menu={false} className="relative">
                  {/* Update 6 · D3: «Чаты» in the middle of the column, the stories and «Изм.» at its right. */}
                  <VibexTitle className="pointer-events-none absolute inset-x-24 top-1/2 -translate-y-1/2 justify-center">{t("vibex.nav.messages")}</VibexTitle>
                  <span className="flex-1" />
                  {stories}
                  <ChatsEditButton className="ml-1" />
                </WindowHeader>
              )}
            />
            {/* The pencil: a new conversation (a person or a group), like the feed's "+" */}
            {!chatEditing && <NewChatFab className="bottom-5 right-5" />}
          </section>
          <section className="relative flex min-w-0 flex-1 flex-col bg-surface">
            {chatId ? (
              <Conversation chatId={chatId} key={chatId} />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-text-tertiary">
                <WindowHeader className="absolute inset-x-0 top-0" />
                <VibexGlyph className="size-16 opacity-30 grayscale" />
                <span className="text-[14px]">{t("vibex.chats.select")}</span>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Update 6 · D3: the title is centred on the content area (not pushed left by the buttons). Главная, Поиск
              and Профиль have none: their header is then only a thin strip over the content (window move, the
              window menu), so no empty bar takes room. */}
          <WindowHeader className={cx("relative", !page && UNTITLED.has(section) ? "pointer-events-none absolute inset-x-0 top-0 z-10 bg-transparent [&_button]:pointer-events-auto" : "bg-surface/90 backdrop-blur")}>
            {!page&&section==="settings"&&<IconButton label="Закрыть настройки" onClick={()=>ui.getState().go(ui.getState().previous)}><RiCloseLine/></IconButton>}
            {page && (
              <IconButton label={t("common.back")} onClick={back} data-testid="vibex-back">
                <RiArrowLeftLine className="size-5" />
              </IconButton>
            )}
            {!page && (!UNTITLED.has(section) || trouble) && <VibexTitle className="pointer-events-none absolute inset-x-28 top-1/2 -translate-y-1/2 justify-center">{UNTITLED.has(section) ? null : t(SECTION_TITLE[section])}</VibexTitle>}
            {/* Step 2.11: the same search button as on phones (Главная, Профиль): it opens the Search tab. */}
            {((!page && section === "me")||page?.kind==="person") && <VibexSearchButton className="ml-auto" />}
          </WindowHeader>
          <div className="scroll-area flex-1">
            <Column>{page ? <PageBody page={page} key={`${page.kind}:${page.id}`} /> : <SectionBody section={section} />}</Column>
          </div>
          {(section === "feed" || section === "me") && !page && <NewPostFab className="bottom-6 right-6" />}
        </div>
      )}
    </>
  );
}

// ----------------------------------------------------------------- mobile

/** Phones: Voyzen layout — avatar opens the side menu; bottom bar Home · New post · Messages. */
function MobileVibex() {
  const t = useT();
  const section = useVibex((s) => s.section);
  const go = useVibex((s) => s.go);
  const stack = useVibex((s) => s.stack);
  const back = useVibex((s) => s.back);
  const chatId = useVibex((s) => s.chatId);
  const chatEditing = useVibex((s) => s.chatEditing && s.section === "chats");
  const drawer = useVibex((s) => s.drawer);
  const drawerProgress = useMotionValue(0);
  const setDrawer = useVibex((s) => s.setDrawer);
  const unread = (useChats().data ?? []).reduce((n, c) => n + c.unread, 0);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const feedTop = useHideOnScroll(scroller, 60, section === "feed" && !chatId && stack.length === 0);
  // A swipe to the right from anywhere opens the side menu (only on the main screens, not over a chat / page).
  const [feedMode]=useFeedMode();
  const settingsChild=useVibex(s=>s.section==="settings"&&!!(s.settingsPage||s.interests))
  useEdgeSwipe(root, { enabled: !settingsChild && (drawer||section!=="feed"||feedMode!=="following") && !chatId && stack.length === 0, open: drawer, setOpen: setDrawer, progress: drawerProgress, width: DRAWER_WIDTH });

  // Step 2.9: a new post is the floating "+" (feed and profile), like the pencil in «Чаты».
  // Step 2.10: Главная | Поиск | Уведомления | Чаты | Профиль.
  const activityUnread = useActivityCount().data?.unread ?? 0;
  const tabs = [
    { key: "feed" as const, label: "vibex.nav.home" as const, line: RiHome5Line, fill: RiHome5Fill },
    { key: "people" as const, label: "vibex.nav.search" as const, line: RiSearchLine, fill: RiSearchFill },
    { key: "activity" as const, label: "vibex.nav.activity" as const, line: RiNotification3Line, fill: RiNotification3Fill },
    { key: "chats" as const, label: "vibex.nav.messages" as const, line: RiChat3Line, fill: RiChat3Fill },
    { key: "me" as const, label: "vibex.nav.profile" as const, line: RiUser3Line, fill: RiUser3Fill },
  ];

  return (
    // Step 2.10: vertical lists scroll natively but leave sideways moves to the page (the drawer swipe starts anywhere).
    <div ref={root} className="vx-has-tabbar relative flex min-h-0 min-w-0 flex-1 flex-col [&_.scroll-area:not(.overflow-x-auto)]:touch-pan-y">
      {/* Step 2.9: the system side drawer — the menu lies under the screen, which slides right over it (no dimming). */}
      <PushDrawer open={drawer} onClose={() => setDrawer(false)} progress={drawerProgress} width={DRAWER_WIDTH} menu={<SidebarPanel variant="drawer" onClose={() => setDrawer(false)} />} testId="vibex-drawer">
      {/* Step 2.11: one header for every tab (search only on Главная and Профиль). Chats bring their own (with the stories). */}
        {/* Step 2.13: no search in Главная's header (the Search tab is right below); its header slides away with the scroll. */}
        {section !== "chats" && section !== "feed" && <VibexHeader title={UNTITLED.has(section) ? undefined : t(SECTION_TITLE[section])} search={section === "me"} />}
        {section === "feed" && (
          // Update 6 · D3: no «Главная» title: the feed switch takes the middle of the header (one row, no empty bar).
          <motion.div className="vx-feed-top absolute inset-x-0 top-0 z-[15]" style={{ y: feedTop.y, opacity: feedTop.opacity }} data-testid="feed-top">
            <VibexHeader action={<FeedInterests/>} center={<FeedModeSwitch className="w-[256px] max-w-full" />} />
          </motion.div>
        )}


      {section === "chats" ? (
        // Step 2.9 (Telegram-like): stacked story avatars beside «Чаты»; pull down for the search, then the stories.
        <ChatsPane
          header={(stories) => <VibexHeader title={t(SECTION_TITLE[section])} beside={stories} action={<ChatsEditButton />} />}
        />
      ) : (
          <div ref={scroller} className={cx("vx-tab-scroll scroll-area flex-1", section === "feed" && "pt-[60px]")} data-testid="vibex-scroll">
            <Column>{section === "feed" ? <Feed switcher={false} /> : <SectionBody section={section} />}</Column>
        </div>
      )}
      {section === "chats" && !chatEditing && <NewChatFab className="right-4" style={{ bottom: "calc(72px + var(--match-bottom))" }} />}
      {(section === "feed" || section === "me") && <NewPostFab className="right-4 bottom-[calc(72px+var(--match-bottom))]" />}

        {/* Step 2.13: the floating tab bar of the reference video (one capsule gliding between the tabs). The window
          frame already keeps the home-indicator area below the app; the content scrolls under the bar. */}
        {!chatEditing && <VibexTabBar
          items={tabs.map((tab) => ({
            ...tab,
            badge: tab.key === "chats" ? unread : tab.key === "activity" ? activityUnread : 0,
            badgeTestId: tab.key === "activity" ? "vibex-activity-unread" : "vibex-unread",
          }))}
          active={section}
          onSelect={go}
        />}



      {/* Chat page */}
      <AnimatePresence>
        {chatId && (
          <SlidePage key={`chat:${chatId}`} onBack={back} z={30}>
            <Conversation chatId={chatId} onBack={back} />
          </SlidePage>
        )}
      </AnimatePresence>

      {/* Pushed pages: person, post */}
      <AnimatePresence>
        {stack.map((p, i) => (
          <SlidePage key={`${p.kind}:${p.id}:${i}`} onBack={back} z={40 + i}>
            <WindowHeader className={p.kind==="person"?"peer-nav":"border-b"}>
              <IconButton label={t("common.back")} onClick={back} data-testid="vibex-back">
                <RiArrowLeftLine className="size-5" />
              </IconButton>
              {p.kind==="person"&&<VibexSearchButton className="ml-auto"/>}
            </WindowHeader>
            <div className="scroll-area flex-1 bg-surface-secondary/50">
              <Column>
                <PageBody page={p} />
              </Column>
            </div>
          </SlidePage>
        ))}
      </AnimatePresence>
      </PushDrawer>
    </div>
  );
}

/**
 * A page over the section (chat, person, post); swipe right to go back.
 * Step 2.9 gesture ownership: a drag that starts on an interactive player
 * (voice waveform, a circle's ring, a carousel — anything marked
 * data-gesture-owner) belongs to it; anywhere else the swipe-back works as
 * before (and only a clearly horizontal drag engages it).
 */
function SlidePage({ children, onBack, z }: { children: ReactNode; onBack: () => void; z: number }) {
  const controls = useDragControls();
  return (
    <motion.div
      // The browser's touch-action stops at the nearest scroller, so vertical lists inside the page are pan-y
      // too: otherwise it claims a horizontal touch (pointercancel) and the swipe back never starts.
      className="absolute inset-0 flex flex-col bg-surface [&_.scroll-area:not(.overflow-x-auto)]:touch-pan-y"
      // dragListener={false} drops motion's own touch-action, so keep vertical scrolling native here.
      style={{ zIndex: z, touchAction: "pan-y" }}
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ duration: 0.32, ease: EASE }}
      drag="x"
      dragListener={false}
      dragControls={controls}
      onPointerDown={(e) => {
        // Step 2.10: one priority for every gesture (os/gesture-priority): players and seeks first.
        if ((e.target as HTMLElement).closest('[data-testid="chat-info"],[data-testid="group-info"]') || !mayStart("chat-swipe-back", e.target)) return;
        controls.start(e);
      }}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0, right: 0.8 }}
      dragDirectionLock
      onDragEnd={(_, info) => (info.offset.x > 110 || info.velocity.x > 700) && onBack()}
      data-testid="vibex-slide-page"
    >
      {children}
    </motion.div>
  );
}

function FeedInterests(){
  const edit=useVibex(s=>s.showInterests)
  return <button type="button" aria-label="Интересы" className="grid size-10 shrink-0 place-items-center rounded-full match-toolbar-icon" onClick={()=>edit(true)}>
    <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M3 7.5h3m5 0h10M3 16.5h10m5 0h3"/>
      <circle cx="8.5" cy="7.5" r="2.5"/><circle cx="15.5" cy="16.5" r="2.5"/>
    </svg>
  </button>
}
