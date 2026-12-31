import { createContext, useContext } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import type { VibexPostDto } from "@voidex/shared";
import type { HistoryKind } from "./data";

/** Step 2.10: "people" is the Search tab, "activity" the Notifications tab. */
export type VibexSection = "feed" | "chats" | "people" | "activity" | "me" | "history" | "bookmarks" | "settings";

/** A page pushed on top of a section (phones slide it in; desktop shows it in the main pane). */
export type VibexPage = { kind: "chat"; id: string } | { kind: "person"; id: string } | { kind: "post"; id: string };

export interface VibexUiState {
  previous: VibexSection;
  section: VibexSection;
  /** Desktop: the chat open next to the list. Phones: the chat page. */
  chatId: string | null;
  stack: VibexPage[];
  historyKind: HistoryKind;
  studio:boolean;showStudio:(open:boolean)=>void;
  bots:boolean;showBots:(v:boolean)=>void;
  interests:boolean;showInterests:(open:boolean)=>void;
  gift:{id:string;name:string}|null;showGift:(chat:{id:string;name:string}|null)=>void;
  premium:boolean;showPremium:(open:boolean)=>void;
  articles:boolean;showArticles:(open:boolean)=>void;
  composing: boolean;
  sharing: VibexPostDto | null;
  /** Comments screen of this post (Voyzen: full surface over the app). */
  commentsFor: string | null;
  /** Phones: the side menu drawer. */
  drawer: boolean;
  /** Update 5 · 4: «Изм.» — the chat list's edit mode (select, pin / unpin, delete, reorder the pinned). */
  chatEditing: boolean;
  setChatEditing: (on: boolean) => void;
  /** Step 2.13: the publications viewer (a person's publications as a feed, from this one on). */
  publication: { userId: string; postId: string; title: string } | null;
  openPublication: (p: { userId: string; postId: string; title: string } | null) => void;
  /** Step 2.9: shared playback speed for voice notes and video circles on this device. */
  circleSpeed: number;
  setCircleSpeed: (speed: number) => void;
  settingsPage:string;
  selectSettings:(page:string)=>void;
  go: (s: VibexSection) => void;
  openChat: (id: string | null) => void;
  push: (p: VibexPage) => void;
  back: () => void;
  setHistoryKind: (k: HistoryKind) => void;
  compose: (open: boolean) => void;
  share: (post: VibexPostDto | null) => void;
  openComments: (postId: string | null) => void;
  setDrawer: (open: boolean) => void;
}

/** UI state of one Vibex window (each window instance gets its own store). */
export function createVibexStore() {
  return createStore<VibexUiState>((set,get) => ({
    previous:"feed",
    section: "feed",
    chatId: null,
    stack: [],
    historyKind: "liked",
    studio:false,showStudio:studio=>set({studio}),
    settingsPage:"",selectSettings:settingsPage=>set({settingsPage}),
    bots:false,showBots:bots=>set({bots}),
    interests:false,showInterests:interests=>set({interests}),
    gift:null,showGift:gift=>set({gift}),
    premium:false,showPremium:premium=>set({premium}),
    articles:false,showArticles:articles=>set({articles}),
    composing: false,
    sharing: null,
    commentsFor: null,
    drawer: false,
    chatEditing: false,
    setChatEditing: (chatEditing) => set({ chatEditing }),
    publication: null,
    openPublication: (publication) => set({ publication }),
    circleSpeed: (()=>{try{const v=Number(localStorage.getItem("match.speed"));return [1.5,2].includes(v)?v:1}catch{return 1}})(),
    setCircleSpeed: (circleSpeed) => {set({circleSpeed});try{localStorage.setItem("match.speed",String(circleSpeed))}catch{}},
    // Step 2.9: "Закладки" live inside "История" (its second tab).
    go: (section) =>
      set(
        section === "bookmarks"
          ? {
              section: "history",
              historyKind: "bookmarks",
              stack: [],
              chatId: null,
              commentsFor: null,
              drawer: false,
              publication: null,
              chatEditing: false,
            }
          : {
              settingsPage:"",
              previous:section==="settings" && get().section!=="settings"?get().section:get().previous,
              section,
              stack: [],
              chatId: null,
              commentsFor: null,
              drawer: false,
              publication: null,
              chatEditing: false,
            },
      ),
    openChat: (chatId) => set({ section: "chats", chatId, stack: [] }),
    // A page opened from the publications viewer (the author) takes its place (the viewer closes).
    push: (p) => set((s) => (p.kind === "chat" ? { section: "chats", chatId: p.id, stack: [], publication: null } : { stack: [...s.stack, p], publication: null })),
    back: () => set((s) => (s.stack.length ? { stack: s.stack.slice(0, -1) } : { chatId: null })),
    setHistoryKind: (historyKind) => set({ historyKind }),
    compose: (composing) => set({ composing }),
    share: (sharing) => set({ sharing }),
    openComments: (commentsFor) => set({ commentsFor }),
    setDrawer: (drawer) => set({ drawer }),
  }));
}

export const VibexStoreContext = createContext<StoreApi<VibexUiState> | null>(null);

export function useVibex<T>(selector: (s: VibexUiState) => T): T {
  const store = useContext(VibexStoreContext);
  if (!store) throw new Error("VibexStoreContext missing");
  return useStore(store, selector);
}

export function useVibexStore() {
  const store = useContext(VibexStoreContext);
  if (!store) throw new Error("VibexStoreContext missing");
  return store;
}

/** Chats currently on screen in some Vibex window: no banner for those. */
export const visibleChats = new Map<string, number>();
export function markVisible(id: string) {
  visibleChats.set(id, (visibleChats.get(id) ?? 0) + 1);
  return () => {
    const n = (visibleChats.get(id) ?? 1) - 1;
    if (n <= 0) visibleChats.delete(id);
    else visibleChats.set(id, n);
  };
}
