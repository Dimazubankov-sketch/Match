import {Trash} from "./jelly"
import {PhotoZoom} from "./photo-zoom"
import {useDragControls} from "motion/react"
import {Options} from "./appearance"
import {RiImageLine,RiFolderLine,RiUserFill} from "@remixicon/react"
import {useMessages} from "./data"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  RiArrowLeftSLine,
  RiBellLine,
  RiNotificationOffLine,

  RiEraserLine,
  RiFileLine,
  RiLinkM,
  RiMic2Line,
  RiMoreFill,
  RiMusic2Line,
  RiPhoneFill,
  RiNotification3Fill,
  RiNotificationOffFill,
  RiVidiconFill,
  RiVidiconLine,
  RiSearch2Line,
  RiProhibited2Line,
  RiSearchLine,
  RiUserLine,
} from "@remixicon/react";
import { VIBEX_CHAT_MEDIA_KINDS, type VibexChatDto, type VibexChatMediaKind, type VibexMessageDto } from "@voidex/shared";
import { VibexAvatar as Avatar } from "@/brand/brand";
import { cx } from "@/lib/cx";
import { DragStrip } from "@/ui/drag-strip";
import { errorMessage } from "@/lib/errors";
import { formatShortDate, useLanguage, useT, type MessageKey } from "@/lib/i18n";
import { IconButton, Spinner } from "@/ui/controls";
import { ConfirmDialog, MenuList, Popover, toast, type MenuItem } from "@/ui/overlays";
import { formatBytes } from "@/apps/mail/attachments";
import { AvatarViewer } from "./avatar-viewer";
import { useChatMedia, useChatSearchIn, useClearChat, useDeleteChat, useFileUrl, useMuteChat, useProfile, useUpdateSettings, useVibexMe } from "./data";
import { formatDuration } from "./recorder";
import { PresenceDot, PresenceLine } from "./presence";

const EASE = [0.22, 1, 0.36, 1] as const;
const TAB_LABEL: Record<VibexChatMediaKind, MessageKey> = {
  media: "vibex.info.tabMedia",
  files: "vibex.info.tabFiles",
  music: "vibex.info.tabMusic",
  voice: "vibex.info.tabVoice",
  links: "vibex.info.tabLinks",
  gifs: "vibex.info.tabGifs",
};

/**
 * Update 2 · C4 / C5: the info page of a direct chat (a tap on the name in the header). The person
 * (avatar, name, presence, @username with its QR code, about), five actions — call, video, sound,
 * search in this chat, more (block, clear the history for me / for everyone, delete the chat, share
 * the profile) — and the chat's media, files, music, voice and video messages, links and GIFs, a page
 * at a time. A tap on any of them goes to that message in the chat.
 */
export function ChatInfo({ chat, onClose, onJump, onCall, onProfile, onDeleted }: { chat: VibexChatDto; onClose: () => void; onJump: (messageId: string) => void; onCall: (kind: "audio" | "video") => void; onProfile: () => void; onDeleted: () => void }) {
  const t = useT();
  const reduced = useReducedMotion();
  const peer = chat.peer!;
  const profile = useProfile(peer.id).data;
  const me = useVibexMe().data;
  const slide=useDragControls()
  const blocked = !!me?.settings.privacy.blocked.includes(peer.id);
  const [viewer, setViewer] = useState(false);
  const [searching, setSearching] = useState(false);
  const [gallery,setGallery]=useState(false);
  const [confirm, setConfirm] = useState<null | "block" | "clear-me" | "clear-all" | "delete-me" | "delete-all">(null);
  const soundRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<null | "clear" | "delete" | "more">(null);
  const mute = useMuteChat();
  const clear = useClearChat();
  const del = useDeleteChat();
  const settings = useUpdateSettings();
  const presence = profile?.person.presence ?? peer.presence;
  const bio = profile?.bio ?? "";
  const go = (id: string) => {
    onClose();
    onJump(id);
  };

  const soundItems: MenuItem[] = [
    chat.muted
      ? { id: "unmute", label: t("vibex.info.muteOff"), icon: <RiBellLine />, onSelect: () => mute.mutate({ id: chat.id, muted: false }) }
      : { id: "mute", label: t("vibex.info.muteOn"), icon: <RiNotificationOffLine />, onSelect: () => mute.mutate({ id: chat.id, muted: true }) },
  ];
  const moreItems: MenuItem[] = [
    ...soundItems,
    {id:"search",label:"Поиск",icon:<RiSearchLine/>,onSelect:()=>setSearching(true)},
    blocked
      ? { id: "unblock", label: t("vibex.info.unblock"), icon: <RiProhibited2Line />, onSelect: () => settings.mutate({ privacy: { blocked: me!.settings.privacy.blocked.filter((x) => x !== peer.id) } }) }
      : { id: "block", label: t("vibex.info.block"), icon: <RiProhibited2Line />, onSelect: () => setConfirm("block"), danger: true },
    {id:"clear-history", label:"Очистить историю",icon:<RiEraserLine/>,onSelect:()=>setMenu("clear")},
    {id:"delete-chat",label:"Удалить чат",icon:<Trash/>,danger:true,onSelect:()=>setMenu("delete")},
  ]
  const options:MenuItem[]=menu==="clear"?[
    {id:"clear-me",label:"Очистить у себя",icon:<RiEraserLine/>,onSelect:()=>setConfirm("clear-me")},
    {id:"clear-all",label:"Очистить у всех",icon:<RiEraserLine/>,danger:true,onSelect:()=>setConfirm("clear-all")}
  ]:menu==="delete"?[
    {id:"delete-me",label:"Удалить у себя",icon:<Trash/>,onSelect:()=>setConfirm("delete-me")},
    {id:"delete-all",label:"Удалить у всех",icon:<Trash/>,danger:true,onSelect:()=>setConfirm("delete-all")}
  ]:moreItems

  const runConfirm = () => {
    const c = confirm;
    setConfirm(null);
    const fail = (e: unknown) => toast({ title: errorMessage(t, e), tone: "danger" });
    if (c === "block") settings.mutate({ privacy: { blocked: [...(me?.settings.privacy.blocked ?? []), peer.id] } }, { onError: fail });
    else if (c === "clear-me" || c === "clear-all") clear.mutate({ id: chat.id, scope: c === "clear-me" ? "me" : "all" }, { onError: fail, onSuccess: () => toast({ title: t("vibex.info.cleared") }) });
    else if (c === "delete-me"||c==="delete-all")
      del.mutate(
        { id: chat.id, scope: c==="delete-all"?"all":"me" },
        {
          onError: fail,
          onSuccess: () => {
            toast({ title: t(c==="delete-all"?"vibex.chats.deletedForAll":"vibex.chats.deletedForMe") });
            onDeleted();
          },
        },
      );
  };

  return (
    <motion.div
      className="absolute inset-0 z-30 flex flex-col bg-surface"
      initial={reduced ? { opacity: 0 } : { x: "100%" }}
      animate={reduced ? { opacity: 1 } : { x: 0 }}
      exit={reduced ? { opacity: 0 } : { x: "100%" }}
      transition={{ duration: 0.28, ease: EASE }}
      drag={gallery||viewer||menu||confirm?false:"x"} dragDirectionLock dragListener={false} dragControls={slide}
      style={{touchAction:"pan-y"}}
      onPointerDown={e=>{if(!(e.target as HTMLElement).closest('[data-gesture-owner],select,input'))slide.start(e)}}
      dragConstraints={{left:0,right:0}} dragElastic={{left:0,right:.85}}
      onDragEnd={(_,i)=>{if(i.offset.x>92||i.offset.x>30&&i.velocity.x>550)searching?setSearching(false):onClose()}}
      data-testid="chat-info"
    >
      <div className="flex h-14 shrink-0 items-center justify-between px-3">
        <IconButton label="Назад" onClick={searching?()=>setSearching(false):onClose}><RiArrowLeftSLine className="size-7"/></IconButton>

      </div>
      {searching?<ChatSearch chat={chat} onPick={go}/>:<>
      <div className="scroll-area min-h-0 flex-1">
        <div className="flex flex-col items-center px-5 pt-5 text-center">
          <button onClick={()=>setViewer(true)}><Avatar name={peer.name} userId={peer.id} version={peer.avatarVersion} size={80}/></button>
          <h2 className="mt-4 max-w-full truncate text-xl font-semibold">{peer.name}</h2>
          <p className="text-[15px] text-text-secondary">@{peer.handle}</p>
          {bio&&<p className="mt-2 text-sm line-clamp-5 break-words">{bio}</p>}
          <div className="my-7 grid grid-cols-4 w-full max-w-sm text-[13px] [&_svg]:mx-auto [&_svg]:mb-2 [&_svg]:size-12 [&_svg]:rounded-full [&_svg]:bg-surface-secondary [&_svg]:p-3">
            {!peer.bot?<><button onClick={onProfile}><RiUserFill/>Профиль</button>
            <button onClick={()=>onCall("audio")}><RiPhoneFill/>Позвонить</button>
            <button onClick={()=>onCall("video")}><RiVidiconFill/>Видео</button></>:<span className="col-span-3 self-center text-text-secondary">Бот · @{peer.handle}</span>}
        <button ref={moreRef}  aria-label="Ещё" onClick={()=>setMenu("more")}><RiMoreFill/>Ещё</button>
          </div>
        </div>
        <Options chat={chat} gallery={()=>setGallery(true)} close={onClose}/>
      </div>
      {gallery&&<Gallery id={chat.id} back={()=>setGallery(false)}/>}
      </>}
      <Popover open={!!menu} onClose={() => setMenu(null)} anchor={moreRef} testId="info-more-menu">
        <MenuList key={menu} items={options} onDone={() => setMenu(null)} />
      </Popover>
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        title={
          confirm === "block"
            ? t("vibex.info.blockTitle", { name: peer.name })
            : confirm === "clear-me"
              ? t("vibex.info.clearMeTitle")
              : confirm === "clear-all"
                ? t("vibex.info.clearAllTitle")
                : t("vibex.info.deleteChat")
        }
        message={confirm === "block" ? t("vibex.info.blockBody") : confirm === "clear-me" ? t("vibex.info.clearMeBody") : confirm === "clear-all" ? t("vibex.info.clearAllBody") : confirm==="delete-all"?"Чат и вся переписка исчезнут у обоих участников. Отменить это действие нельзя.":"Чат и история исчезнут только у вас. У собеседника переписка останется."}
        confirmLabel={confirm === "block" ? t("vibex.info.block") : confirm?.startsWith("delete") ? t("vibex.info.deleteChat") : t("vibex.info.clear")}
        danger
        testId="chat-info-confirm"
      />
      <AvatarViewer person={viewer ? peer : null} onClose={() => setViewer(false)} />
    </motion.div>
  );
}

/** C4: search in this chat (newest first); a tap goes to the message. */
function ChatSearch({ chat, onPick }: { chat: VibexChatDto; onPick: (id: string) => void }) {
  const t = useT();
  const lang = useLanguage();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 220);
    return () => window.clearTimeout(id);
  }, [q]);
  const res = useChatSearchIn(chat.id, debounced);
  const items = useMemo(() => res.data?.pages.flatMap((p) => p.items) ?? [], [res.data]);
  const more = useLoadMore(res.hasNextPage && !res.isFetchingNextPage, () => void res.fetchNextPage());
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="vx-search vx-search-md m-3 shrink-0">
        <span className="match-hint" aria-hidden><RiSearchLine />{t("vibex.info.searchPlaceholder")}</span>
        <RiSearchLine className="size-[18px] text-text-tertiary" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("vibex.info.searchPlaceholder")} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" data-testid="chat-search-input" />
      </label>
      <div className="scroll-area min-h-0 flex-1 px-1.5">
        {debounced && res.isPending && (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        )}
        {debounced && !res.isPending && !items.length && <p className="py-8 text-center text-[14px] text-text-tertiary">{t("vibex.info.nothingFound")}</p>}
        {items.map((m) => (
          <button key={m.id} type="button" onClick={() => onPick(m.id)} className="flex w-full flex-col rounded-xl px-3 py-2.5 text-left hover:bg-surface-hover" data-testid="chat-search-result" data-message-id={m.id}>
            <span className="text-[12px] text-text-tertiary">{formatShortDate(m.createdAt, lang)}</span>
            <span className="line-clamp-2 text-[14.5px]">{highlight(m.text, debounced)}</span>
          </button>
        ))}
        <div ref={more} />
      </div>
    </div>
  );
}

function highlight(text: string, q: string): ReactNode {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (!q || i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-primary/15 px-0.5 text-text">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/** Calls `load` when the returned element comes near the viewport. */
function useLoadMore(enabled: boolean, load: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const fn = useRef(load);
  fn.current = load;
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && fn.current(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [enabled]);
  return ref;
}

/** C5: the chat's content by kind, a page at a time (pictures and GIFs in a grid, the rest as rows). */
function Thumb({ fileId, video, onClick }: { fileId: string; video: boolean; onClick: () => void }) {
  const { data: src } = useFileUrl(fileId);
  return (
    <button type="button" onClick={onClick} className="relative aspect-square overflow-hidden bg-surface-secondary" data-testid="chat-tab-thumb">
      {src && (video ? <video src={src} muted playsInline preload="metadata" className="size-full object-cover" /> : <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />)}
      {video && <RiVidiconLine className="absolute bottom-1.5 left-1.5 size-4 text-white drop-shadow" />}
    </button>
  );
}

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

function Gallery({id,back}:{id:string;back:()=>void}){
 const q=useMessages(id)
 const [tab,set]=useState(0),[photo,view]=useState<string|null>(null)
 const messages=q.data?.pages.flatMap(p=>p.items)||[]
 const files=messages.filter(m=>m.kind!=="circle").flatMap(m=>m.files)
 const media=files.filter(f=>['image','video'].includes(f.kind))
 const docs=files.filter(f=>!media.includes(f))
 const links=messages.flatMap(m=>m.text?.match(URL_RE)||[])
 const i=media.findIndex(f=>f.id===photo)
 const src=useFileUrl(i>=0?photo:null).data
 const start=useRef(0)
 const icons=[RiImageLine,RiFolderLine,RiLinkM],Icon=icons[tab]
 const y=useRef(0)
 return <section onTouchStart={e=>{e.stopPropagation();if(!photo){start.current=e.touches[0].clientX;y.current=e.touches[0].clientY}}} onTouchEnd={e=>{const t=e.changedTouches[0];e.stopPropagation()
 const dx=t.clientX-start.current
 if(photo||Math.abs(dx)<Math.max(45,Math.abs(t.clientY-y.current)*1.5))return
 if(dx>0&&tab===0&&start.current<32)back()
 else set(Math.min(2,Math.max(0,tab-Math.sign(dx))))}} className="absolute inset-0 z-30 flex flex-col bg-surface text-text">
 <header className="relative flex h-14 shrink-0 items-center justify-center gap-7 bg-surface">
 <button aria-label="Назад" className="absolute left-4" onClick={back}><RiArrowLeftSLine className="size-7"/></button>
 {icons.map((I,j)=><button key={j} aria-label={['Медиа','Документы','Ссылки'][j]} onClick={()=>set(j)} className={'p-2 '+(j===tab?'text-primary':'opacity-50')}><I/></button>)}
 </header>
 {q.isLoading?<Spinner/>:![media,docs,links][tab].length?<div className="m-auto px-6 text-center"><Icon className="mx-auto mb-7 size-24 rounded-full bg-primary/10 text-primary p-6"/><h3 className="text-lg font-semibold">Нет {['медиафайлов','документов','ссылок'][tab]}</h3><p className="mt-2 text-text-secondary">{tab===2?'Отправьте ссылку в чате':'Нажмите на скрепку в чате, чтобы поделиться '+(tab?'файлом':'фото и видео')}</p></div>:
 <div className="scroll-area min-h-0 flex-1">
 {tab===0?<div className="grid grid-cols-3 gap-0.5">{media.map((f,j)=><Thumb key={j} fileId={f.id} video={f.kind==='video'} onClick={()=>view(f.id)}/>)}</div>:
 tab===1?docs.map((f,j)=><DocumentRow key={j} file={f}/>):links.map((l,j)=><a className="block break-all border-b border-border p-5 text-primary" key={j} href={l} target="_blank" rel="noopener noreferrer">{l}</a>)}
 </div>}
 {i>=0&&<div data-photo-view="" className="absolute inset-0 flex items-center justify-center bg-black text-white" onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const d=start.current-e.changedTouches[0].clientX;if(media[i]?.kind==="video"&&Math.abs(d)>50)view(media[i+Math.sign(d)]?.id||photo)}}>
 {src&&(media[i].kind==='video'?<video controls playsInline src={src} className="max-h-full w-full"/>:<PhotoZoom close={()=>view(null)} key={photo} src={src} go={d=>view(media[i+d]?.id||photo)}/>)}
 <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-black/60 p-3">
 <button onClick={()=>view(null)} aria-label="Закрыть"><RiArrowLeftSLine/></button>
 <button disabled={!i} onClick={()=>view(media[i-1].id)}>Назад</button>{i+1} / {media.length}<button disabled={i===media.length-1} onClick={()=>view(media[i+1].id)}>Далее</button>
 </div></div>}
 </section>
}
function DocumentRow({file}:any){
 const url=useFileUrl(file.id).data
 return <div className="border-b border-border p-4"><a className="block truncate" download={file.filename} href={url}><RiFileLine className="mr-3 inline"/>{file.filename}</a>{file.kind==='audio'&&url&&<audio controls src={url}/>}</div>
}
