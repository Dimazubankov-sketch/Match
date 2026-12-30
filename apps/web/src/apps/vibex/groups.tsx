import {useQuery as useContactQuery} from "@tanstack/react-query"
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RiArrowLeftLine, RiCameraLine, RiCheckLine, RiCloseLine, RiGroupLine, RiLogoutBoxRLine, RiPencilLine } from "@remixicon/react";
import { VIBEX_GROUP_MEMBERS_MAX, VIBEX_GROUP_TITLE_MAX, type VibexChatDto, type VibexFileDto, type VibexPersonDto } from "@voidex/shared";
import { VibexAvatar as Avatar, initials } from "@/brand/brand";
import { ApiError, api } from "@/lib/api";
import { cx } from "@/lib/cx";
import { errorMessage } from "@/lib/errors";
import { useT } from "@/lib/i18n";
import { queryClient } from "@/lib/query";
import { Button, Spinner } from "@/ui/controls";
import { ConfirmDialog, Sheet, toast } from "@/ui/overlays";
import { filesApi, useChats, useFileUrl, usePeople, vk } from "./data";
import { useVibex } from "./store";
import { VoidexSearchField } from "@/ui/search-field";

const GROUP_PICTURE = "image/jpeg,image/png,image/webp";

/** A group's picture, or its initials on the VOIDEX violet. */
export function GroupAvatar({ title, fileId, size = 40, className }: { title: string; fileId: string | null; size?: number; className?: string }) {
  const url = useFileUrl(fileId).data;
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: url ? undefined : "linear-gradient(135deg, #a996ff, #6a4df5)" }}
      aria-hidden
      data-testid="group-avatar"
    >
      {url ? <img src={url} alt="" className="size-full object-cover" draggable={false} /> : initials(title) || <RiGroupLine className="size-1/2" />}
    </span>
  );
}

/** A chat's avatar: the person, or the group. */
export function ChatAvatar({ chat, size }: { chat: VibexChatDto; size: number }) {
  if (chat.group) return <GroupAvatar title={chat.group.title} fileId={chat.group.avatarFileId} size={size} />;
  const p = chat.peer!;
  return <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={size} />;
}

export const chatTitle = (chat: VibexChatDto) => chat.group?.title ?? chat.peer?.name ?? "";

/** The round pencil button of the chat list (like the "+" of the feed): a new conversation. */
export function NewChatFab({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        className={cx("absolute z-10 flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-float", className)}
        style={style}
        whileTap={{ scale: 0.94 }}
        aria-label={t("vibex.group.new")}
        title={t("vibex.group.new")}
        data-testid="vibex-new-chat"
      >
        <RiPencilLine className="size-6" />
      </motion.button>
      <NewChatSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * New group (the pencil in «Чаты»): pick the members (search), then the
 * group's name and an optional picture. Step 2.10: one person makes a group
 * too; a private chat starts from search, a profile or a shared post.
 */
export function NewChatSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const openChat = useVibex((s) => s.openChat);
  const [step, setStep] = useState<"people" | "group">("people");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<VibexPersonDto[]>([]);
  const [title, setTitle] = useState("");
  const [picture, setPicture] = useState<VibexFileDto | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const chats = useChats();
  const people = usePeople(q.trim());
  const fileInput = useRef<HTMLInputElement>(null);
  const pictureUrl = useFileUrl(picture?.id ?? null).data;

  const contacts = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fromChats = (chats.data ?? []).flatMap((c) => (c.peer ? [c.peer] : [])).filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.address.includes(needle));
    const seen = new Set(fromChats.map((p) => p.id));
    return [...fromChats, ...(people.data ?? []).filter((p) => !seen.has(p.id))].slice(0, 30);
  }, [chats.data, people.data, q]);

  const reset = () => {
    setStep("people");
    setQ("");
    setPicked([]);
    setTitle("");
    setPicture(null);
  };
  const close = (created = false) => {
    // A picture uploaded for a group that was never created is not kept.
    if (!created && picture) void filesApi.discard(picture.id).catch(() => undefined);
    reset();
    onClose();
  };

  const toggle = (p: VibexPersonDto) =>
    setPicked((x) => (x.some((y) => y.id === p.id) ? x.filter((y) => y.id !== p.id) : x.length >= VIBEX_GROUP_MEMBERS_MAX ? x : [...x, p]));

  // Step 2.10: the pencil makes a group (a private chat starts from search or a profile).
  const next = () => setStep("group");

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const f = await filesApi.upload(file, "group");
      if (picture) void filesApi.discard(picture.id).catch(() => undefined);
      setPicture(f);
    } catch (e) {
      toast({ title: errorMessage(t, e), tone: "danger" });
    } finally {
      setUploading(false);
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      const chat = await api.post<VibexChatDto>("/api/vibex/groups", { title: title.trim(), memberIds: picked.map((p) => p.id), ...(picture ? { avatarFileId: picture.id } : {}) });
      queryClient.setQueryData(vk.chat(chat.id), chat);
      void queryClient.invalidateQueries({ queryKey: vk.chats });
      openChat(chat.id);
      close(true);
    } catch (e) {
      const who = e instanceof ApiError && typeof e.details.userId === "string" ? picked.find((p) => p.id === e.details.userId) : null;
      toast({ title: who ? t("vibex.group.cantAdd", { name: who.name }) : errorMessage(t, e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => close()}
      title={t("vibex.group.new")}
      width={520}
      testId="new-chat"
      footer={
        step === "people" ? (
          <Button onClick={next} disabled={!picked.length} data-testid="new-chat-next">
            {t("common.next")}
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep("people")}>
              <RiArrowLeftLine className="size-4" /> {t("common.back")}
            </Button>
            <Button onClick={() => void create()} disabled={!title.trim() || uploading} loading={busy} data-testid="new-group-create">
              {t("vibex.group.create")}
            </Button>
          </>
        )
      }
    >
      {step === "people" ? (
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] text-text-secondary">{t("vibex.group.pickHint")}</p>
          <VoidexSearchField
            autoFocus
            value={q}
            onChange={setQ}
            placeholder={t("vibex.people.search")}
            testId="new-chat-search"
            trailing={people.isFetching ? <Spinner size={14} /> : undefined}
          />
          {picked.length > 0 && (
            <div className="flex flex-wrap gap-1.5" data-testid="new-chat-picked">
              {picked.map((p) => (
                <button key={p.id} type="button" onClick={() => toggle(p)} className="flex items-center gap-1.5 rounded-full bg-primary-soft py-1 pl-1 pr-2 text-[13px] font-medium text-primary-strong">
                  <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={22} />
                  {p.firstName || p.name}
                  <RiCloseLine className="size-3.5" />
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col" data-testid="new-chat-contacts">
            {contacts.map((p) => {
              const on = picked.some((x) => x.id === p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p)}
                  aria-pressed={on}
                  className="flex items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-surface-hover"
                  data-testid="new-chat-contact"
                >
                  <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                    <span className="block truncate text-[12.5px] text-text-tertiary">{p.address}</span>
                  </span>
                  <span className={cx("flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition", on ? "border-primary bg-primary text-white" : "border-border-strong")}>
                    {on && <RiCheckLine className="size-4" />}
                  </span>
                </button>
              );
            })}
            {!contacts.length && !people.isFetching && <div className="py-6 text-center text-[14px] text-text-tertiary">{q.trim() ? t("vibex.people.empty") : t("vibex.people.hint")}</div>}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 pb-2">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="relative grid size-24 place-items-center overflow-hidden rounded-full bg-primary-soft text-primary"
            aria-label={t("vibex.group.picture")}
            data-testid="new-group-picture"
          >
            {pictureUrl ? <img src={pictureUrl} alt="" className="size-full object-cover" /> : <RiCameraLine className="size-8" />}
            {uploading && (
              <span className="absolute inset-0 grid place-items-center bg-white/60">
                <Spinner />
              </span>
            )}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={GROUP_PICTURE}
            className="hidden"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = "";
            }}
            data-testid="new-group-file"
          />
          <span className="-mt-2 text-[12.5px] text-text-tertiary">{t("vibex.group.pictureHint")}</span>
          <input
            autoFocus
            value={title}
            maxLength={VIBEX_GROUP_TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("vibex.group.titlePlaceholder")}
            className="h-12 w-full rounded-2xl border border-border bg-surface-secondary px-4 text-[16px] outline-none focus:border-text-secondary"
            data-testid="new-group-title"
            onKeyDown={(e) => e.key === "Enter" && title.trim() && !busy && void create()}
          />
          <div className="w-full">
            <div className="px-1 pb-1.5 text-[12px] font-semibold uppercase tracking-wide text-text-tertiary">{t("vibex.group.members", { n: picked.length + 1 })}</div>
            <div className="flex flex-wrap gap-1.5">
              {picked.map((p) => (
                <span key={p.id} className="flex items-center gap-1.5 rounded-full bg-surface-secondary py-1 pl-1 pr-2.5 text-[13px]">
                  <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={22} />
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}

import {MemberMenu,MemberRow,type Target} from "./member-menu"
import {useEffect} from "react"
import {useClearChat,useDeleteChat} from "./data"
import {useVibexSelf} from "./vibex-session"
import {RiEraserLine,RiDeleteBin6Line,RiNotification3Fill,RiNotificationOffFill,RiNotification3Line,RiNotificationOffLine,RiSearchLine,RiMoreFill,RiUserAddLine,RiLink,RiShieldStarLine,RiForbidLine,RiPaintBrushLine,RiArrowLeftSLine,RiArrowRightSLine} from "@remixicon/react"

export function countMembers(n:number){
 const unit=n%100>=11&&n%100<=14?"участников":n%10===1?"участник":n%10>=2&&n%10<=4?"участника":"участников"
 return n+" "+unit
}
const labels={info:"Беседа",settings:"Настройки",add:"Добавить участника",access:"Тип группы",invite:"Пригласительные ссылки",theme:"Оформление",rights:"Администраторы",ban:"Чёрный список"}
type Page=keyof typeof labels
const themes={plain:"Без темы",orbit:"Молоко",ice:"Лаванда",dusk:"Фиалка",mint:"Сливки и лаванда"}
type Props={chat:VibexChatDto;open:boolean;onClose:()=>void;onSearch:()=>void}
export function GroupInfoSheet(props:Props){return props.open?<GroupPanel {...props}/>:null}

function GroupPanel({chat,onClose,onSearch}:Props){
 const g=chat.group!,me=useVibexSelf()?.id||"",owner=g.role==="owner"
 const can=(key:string)=>owner||g.admins?.[me]?.includes(key)
 const [picked,pick]=useState<string[]>([])
 const [page,go]=useState<Page>("info"),[query,search]=useState(""),[busy,wait]=useState(false)
 const [title,rename]=useState(g.title),[error,warn]=useState(""),[copied,copy]=useState("")
 const [target,select]=useState<Target|null>(null)
 const active=g.members.find(m=>m.id===target?.id)
 const profile=(id:string)=>{onClose();push({kind:"person",id})}
 const dialog=useRef<HTMLDialogElement>(null)
 const [menu,popup]=useState<"main"|"sound"|"clear"|"delete"|null>(null)
 const clear=useClearChat(),remove=useDeleteChat()
 const swipe=useRef<{x:number;y:number;start:number}|null>(null)
 function movePanel(e:React.TouchEvent){
  const d=dialog.current,t=e.touches[0],start=swipe.current
  if(!d||!start||!t||target)return
  const dx=t.clientX-start.x,dy=Math.abs(t.clientY-start.y)
  if(dy>10&&dy>Math.abs(dx)){cancelSwipe();return}
  if(dx>8&&dx>dy*1.35){
   d.style.transition="none"
   d.style.transform="translateX("+dx*.85+"px)"
  }
 }
 function cancelSwipe(){
  swipe.current=null
  if(dialog.current){
   dialog.current.style.transition="transform .22s ease-out"
   dialog.current.style.transform=""
  }
 }
 const finish=(e:React.TouchEvent)=>{
  const down=swipe.current,t=e.changedTouches[0],d=dialog.current
  swipe.current=null
  if(!down||!t||!d)return
  const dx=t.clientX-down.x
  if(dx>Math.abs(t.clientY-down.y)*1.4&&(dx>90||dx>30&&dx/(performance.now()-down.start)>.6)){
   if(page==="info"&&!menu){
    d.style.transition="transform .22s ease-out"
    d.style.transform="translateX(110vw)"
    setTimeout(()=>{if(d.open)onClose()},220)
    return
   }
   back()
  }
  cancelSwipe()
 }
 async function erase(scope:"me"|"all"){
  const deleting=menu==="delete"
  if(!confirm((deleting?"Удалить беседу":"Очистить историю")+(scope==="me"?" у себя?":" у всех участников?")+" Отменить действие нельзя."))return
  popup(null);wait(true)
  try{
   await (deleting?remove:clear).mutateAsync({id:chat.id,scope})
   onClose()
   if(deleting)open(null)
  }catch{warn("Не удалось выполнить действие. Проверьте права и подключение.")}
  finally{wait(false)}
 }
 const open=useVibex(s=>s.openChat),push=useVibex(s=>s.push)
 useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close()},[])
 useEffect(()=>{warn("");copy("");dialog.current?.scrollTo(0,0)},[page])
 const [access,setAccess]=useState(g.access),[alias,setAlias]=useState(g.alias||"")
 const [approval,approve]=useState(!!g.approval),[protect,protectText]=useState(!!g.noCopy)
 const [options,more]=useState(""),from=useRef<Page>("settings")
 const prefix=location.origin+"/?join="
 const dirty=access!==g.access||(access==="open"&&alias!==(g.alias||""))||approval!==!!g.approval||protect!==!!g.noCopy
 const valid=access!=="open"||!alias||/^[a-z][a-z0-9_]{3,27}$/.test(alias)
 function links(){from.current=page;go("invite")}
 useEffect(()=>{
  more("")
  if(page==="settings"){
   setAccess(g.access);setAlias(g.alias||"");approve(!!g.approval);protectText(!!g.noCopy)
  }
 },[page,g.access,g.alias,g.approval,g.noCopy])
 const inviteCard=(token:string,extra=false)=>{
  const url=prefix+token
  async function share(native=false){
   try{
    if(native&&navigator.share)await navigator.share({title:g.title,url})
    else{await navigator.clipboard.writeText(url);copy(token)}
   }catch(e){if((e as Error).name!=="AbortError")warn("Выделите ссылку, чтобы скопировать её вручную.")}
  }
  return <section key={token} className="join-card">
   <div><input readOnly aria-label="Ссылка" value={url} onFocus={e=>e.target.select()}/>
    <button aria-label="Действия со ссылкой" onClick={()=>more(options===token?"":token)}><RiMoreFill/></button></div>
   {options===token&&<button className="gp-row text-danger" onClick={()=>{
    if(confirm("Старая ссылка перестанет работать. Продолжить?"))void update(extra?"revoke":"invite",{token})
    more("")
   }}>{extra?"Отозвать ссылку":"Заменить ссылку"}</button>}
   <div><button onClick={()=>share()}>{copied===token?"Скопировано":"Копировать"}</button>
   <button onClick={()=>share(true)}>Поделиться</button></div>
   <p>{g.usage?.[token]?"Вступили по ссылке · "+g.usage[token]:"Никто пока не присоединился"}</p>
  </section>
 }
 const back=()=>{
  if(menu)return popup(menu==="main"||menu==="sound"?null:"main")
  if(options)return more("")
  if(page==="invite")return go(from.current)
  if(page==="info")return onClose()
  if(page==="settings")rename(g.title)
  go(["access","theme","rights","ban","invite"].includes(page)?"settings":"info")
 }
 const base="/api/vibex/groups/"+chat.id
 async function update(action:string,data:Record<string,unknown>={},next?:Page){
  if(busy)return
  wait(true);warn("");copy("")
  try{
   if(action==="leave"){
    await api.post(base+"/leave")
    onClose();open(null)
    queryClient.removeQueries({queryKey:vk.chat(chat.id)})
   }else{
    if(action==="photo")data={avatarFileId:(await filesApi.upload(data.file as File,"group")).id}
    const c=action==="patch"||action==="photo"?await api.patch<VibexChatDto>(base,data):await api.post<VibexChatDto>(base+"/manage",{action,...data})
    await queryClient.cancelQueries({queryKey:vk.chat(chat.id)})
    queryClient.setQueryData(vk.chat(chat.id),c)
    if(action==="photo"||data.title)void queryClient.invalidateQueries({queryKey:vk.messages(chat.id)})
    if(next)go(next)
   }
   void queryClient.invalidateQueries({queryKey:vk.chats})
   return true
  }catch{if(!target)warn(action==="access"&&data.alias?"Не удалось сохранить. Проверьте, свободен ли адрес, и повторите попытку.":"Не удалось сохранить изменения. Проверьте подключение и права.");return false}
  finally{wait(false)}
 }
 const row=(key:Page,Icon:typeof RiGroupLine,color:string,value="")=><button className="gp-row" onClick={()=>key==="invite"?links():go(key)}><Icon style={{background:color}}/>{labels[key]}<small>{value}</small><RiArrowRightSLine/></button>
 const members=g.members
 const person=(p:VibexPersonDto)=><><Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={39}/><span className="min-w-0 flex-1 truncate">{p.name}<small className="block">{p.presence?.state==="online"?"в сети":p.presence?"был(а) недавно":p.address}</small></span></>
 const picture=<GroupAvatar title={g.title} fileId={g.avatarFileId} size={94}/>
 const action=(Icon:typeof RiGroupLine,label:string,fn:()=>void)=><button onClick={fn}><Icon size={21}/>{label}</button>
 return <dialog ref={dialog} className="gp" data-adding={page==="add"||undefined} data-gesture-owner onPointerDown={e=>e.stopPropagation()}
 onTouchStart={e=>{const t=e.touches[0];swipe.current=!busy&&!target&&e.touches.length===1&&!(e.target as HTMLElement).closest("input,textarea")?{x:t.clientX,y:t.clientY,start:performance.now()}:null}}
 onTouchMove={movePanel} onTouchEnd={finish} onTouchCancel={cancelSwipe} data-testid="group-info" aria-label={labels[page]} onCancel={e=>{e.preventDefault();back()}}>
 <div className="gp-inner">
 <header><button aria-label="Назад" onClick={back}>{page==="access"||page==="add"?<RiCloseLine/>:<RiArrowLeftSLine/>}</button>{page!=="info"&&<strong>{page==="add"?"Добавить":labels[page]}</strong>}
 {page==="add"?<button className="gp-save disabled:opacity-40" aria-label="Добавить выбранных" disabled={!picked.length||busy||picked.length+members.length>50} onClick={()=>update("addMany",{ids:picked},"info")}><RiCheckLine/></button>:page==="access"&&owner?<button aria-label="Сохранить тип группы" className="gp-save" disabled={busy||!dirty||!valid} onClick={()=>update("access",{value:access,alias,approval,noCopy:protect},"settings")}><RiCheckLine/></button>:page==="settings"&&can("edit")?<button className="gp-save" disabled={!title.trim()||busy} aria-label="Сохранить" onClick={()=>update("patch",{title},"info")}><RiCheckLine/></button>:<span/>}</header>
 {error&&<p role="alert" className="text-danger">{error}</p>}
 <fieldset disabled={busy}>
 {page==="info"&&<>
 <div className="gp-hero">{picture}<h2>{g.title}</h2><p>{countMembers(members.length)}</p></div>
 <nav>
 <button onClick={()=>go("settings")}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M9 7h12M3 17h12"/><circle cx="6" cy="7" r="3"/><circle cx="18" cy="17" r="3"/></svg>Настройки</button>
 {action(chat.muted?RiNotificationOffFill:RiNotification3Fill,"Звук",()=>popup("sound"))}
 {action(RiSearchLine,"Поиск",onSearch)}
 {action(RiMoreFill,"Ещё",()=>popup("main"))}
 {menu&&<><div className="gp-dismiss" onClick={()=>popup(null)}/>
 <motion.div className={menu==="sound"?"gp-more gp-sound":"gp-more"} role="menu" key={menu} initial={{scale:.92,opacity:0}} animate={{scale:1,opacity:1}} transition={{duration:.16}}>
 {menu==="sound"?<>
 {["Включить уведомления","Без звука на час","На 8 часов","На сутки","Выключить уведомления"].map((text,i)=>
  <button key={i} onClick={()=>{popup(null);void update("patch",{muted:i!==0,seconds:[0,3600,28800,86400,0][i]})}}>
   {i?<RiNotificationOffLine/>:<RiNotification3Line/>}{text}
   {((!chat.muted&&!i)||(chat.muted&&!chat.muteUntil&&i===4))&&<RiCheckLine className="ml-auto"/>}
  </button>)}
 {chat.muted&&chat.muteUntil?<p>До {new Date(chat.muteUntil).toLocaleString("ru")}</p>:null}
 </>:menu==="main"?<>
 <button onClick={()=>{popup(null);void update("patch",{muted:!chat.muted})}}>{chat.muted?<RiNotification3Line/>:<RiNotificationOffLine/>}{chat.muted?"Включить":"Выключить"} уведомления</button>
 <button onClick={onSearch}><RiSearchLine/>Поиск</button>
 {can("invite")&&<button onClick={()=>{popup(null);links()}}><RiLink/>Пригласительная ссылка</button>}
 <button onClick={()=>popup("clear")}><RiEraserLine/>Очистить историю</button>
 <button className="text-danger" onClick={()=>popup("delete")}><RiDeleteBin6Line/>Удалить чат</button>
 <button className="text-danger" onClick={()=>{if(confirm(owner?"Выйти из беседы? Права владельца перейдут следующему участнику.":"Выйти из беседы?"))void update("leave")}}><RiLogoutBoxRLine/>Покинуть беседу</button>
 </>:<>
 <button onClick={()=>erase("me")}>{menu==="clear"?<RiEraserLine/>:<RiDeleteBin6Line/>}{menu==="clear"?"Очистить":"Удалить"} у себя</button>
 {owner&&<button className="text-danger" onClick={()=>erase("all")}>{menu==="clear"?<RiEraserLine/>:<RiDeleteBin6Line/>}{menu==="clear"?"Очистить":"Удалить"} у всех</button>}
 </>}
 </motion.div></>}
 </nav>
 {can("invite")&&<section><button className="gp-row text-primary" onClick={()=>{search("");pick([]);go("add")}}><RiUserAddLine/>Добавить участника</button></section>}
 <section>{members.map((p,i)=><MemberRow key={p.id} select={()=>profile(p.id)} show={bounds=>{swipe.current=null;select({id:p.id,bounds})}}>
  {person(p)}
  <span className="flex max-w-[45%] flex-wrap justify-end gap-1">
   {g.tags?.[p.id]&&<em className="truncate">{g.tags[p.id]}</em>}
   {g.restricted?.includes(p.id)&&<em>только чтение</em>}
   {(!i||g.admins?.[p.id])&&<em>{i?"админ":"владелец"}</em>}
  </span>
 </MemberRow>)}</section>
 </>}
 {page==="settings"&&<>
 {can("edit")&&<><label className="gp-hero cursor-pointer text-primary">{picture}Изменить фото<input hidden type="file" accept={GROUP_PICTURE} onChange={e=>{const file=e.target.files?.[0];if(file)void update("photo",{file})}}/></label>
 <section><input aria-label="Название беседы" maxLength={VIBEX_GROUP_TITLE_MAX} value={title} onChange={e=>rename(e.target.value)}/></section></>}
 <section>{row("access",RiGroupLine,"#4586ef",g.access==="open"?"Публичная":"Частная")}</section>
 {(can("invite")||can("edit"))&&<section>{can("invite")&&row("invite",RiLink,"#efa52d")}{can("edit")&&row("theme",RiPaintBrushLine,"#9964ee")}</section>}
 <section>{row("rights",RiShieldStarLine,"#39b76d",String(Object.keys(g.admins||{}).length))}{can("ban")&&row("ban",RiForbidLine,"#ef5858",String(g.banned.length))}</section>
 </>}
 {page==="access"&&<div className="join-panel">
  <h3>Тип группы</h3>
  <section role="radiogroup">{(["open","link"] as const).map((value,i)=>
   <button className="gp-row" role="radio" aria-checked={value===access} key={value} disabled={!owner} onClick={()=>setAccess(value)}>
    <RiCheckLine className={value===access?"text-primary":"invisible"}/>{i?"Частная":"Публичная"}
   </button>)}</section>
  <p>{access==="open"?"Группу можно найти по названию или короткому адресу.":"Вступить можно по приглашению или по ссылке."}{!owner&&" Тип меняет владелец."}</p>
  {access==="open"?<>
   <h3>Публичная ссылка</h3>
   <section><label className="gp-row"><span>?join=</span><input value={alias} maxLength={28} placeholder="название" disabled={!owner} onChange={e=>setAlias(e.target.value.toLowerCase())}/></label></section>
   <p className={valid?"":"text-danger"}>От 4 до 28 латинских букв, цифр и подчёркиваний. Начните с буквы.</p>
   {alias&&alias===g.alias&&<section><input readOnly value={prefix+alias} onFocus={e=>e.target.select()}/></section>}
  </>:can("invite")&&g.invite?<><h3>Ссылка-приглашение</h3>{inviteCard(g.invite)}</>:null}
  {can("invite")&&<section><button className="gp-row text-primary" onClick={links}><RiLink/>Управление приглашениями<RiArrowRightSLine className="ml-auto"/></button></section>}
  <section><label className="gp-row">Заявки на вступление<input type="checkbox" role="switch" disabled={!owner} checked={approval} onChange={e=>approve(e.target.checked)}/></label></section>
  <p>Заявки будут ждать одобрения в разделе приглашений.</p>
  <h3>Пересылка сообщений</h3>
  <section><label className="gp-row">Запретить копирование<input type="checkbox" role="switch" disabled={!owner} checked={protect} onChange={e=>protectText(e.target.checked)}/></label></section>
  <p>Скрывает копирование и пересылку в Match. Снимки экрана остаются возможны.</p>
 </div>}
 {page==="invite"&&<div className="join-panel">
  <div className="join-symbol"><RiLink/></div>
  <p className="text-center">Поделитесь ссылкой, чтобы пригласить людей в беседу «{g.title}».</p>
  {!!g.requests?.length&&<><h3>Заявки на вступление</h3><section>{g.requests.map(p=><div key={p.id} className="gp-row">
   {person(p)}{[true,false].map(accept=><button key={String(accept)} className={accept?"text-primary":"text-danger"} aria-label={accept?"Принять":"Отклонить"} onClick={()=>update("request",{userId:p.id,accept})}>{accept?<RiCheckLine/>:<RiCloseLine/>}</button>)}
  </div>)}</section></>}
  <h3>Ссылка-приглашение</h3>
  {g.invite?inviteCard(g.invite):<section><button className="gp-row text-primary" onClick={()=>update("invite")}>Создать основную ссылку</button></section>}
  <h3>Дополнительные ссылки</h3>
  {g.extraLinks?.map(token=>inviteCard(token,true))}
  {(g.extraLinks?.length||0)<20&&<section><button className="gp-row text-primary" onClick={()=>update("extra")}>＋ Создать ссылку</button></section>}
  <p>Каждую дополнительную ссылку можно отозвать отдельно.</p>
 </div>}
 {page==="theme"&&<><p>Фон изменится у всех участников.</p><section>{Object.entries(themes).map(([value,name])=><button className="gp-row" key={value} onClick={()=>update("theme",{value},"info")}><span data-wall={value} className="size-9 rounded-xl border border-border bg-surface-secondary"/>{name}{((chat as any).theme?.id||"plain")===value&&<RiCheckLine className="ml-auto text-primary"/>}</button>)}</section></>}
 {page==="add"&&<>
  <section><input type="search" placeholder="Поиск контактов или пользователей" value={query} onChange={e=>search(e.target.value)}/></section>
  <button className="gp-row text-primary" onClick={links}><RiLink/>Ссылка-приглашение</button>
  {picked.length+members.length>50&&<p>В беседе может быть до 50 участников</p>}
  <Candidates query={query} skip={[...members,...(g.banned||[])]} picked={picked} toggle={id=>pick(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}/>
 </>}
 {page==="rights"&&<><p>{can("promote")?"Выберите участника для настройки прав.":"Администраторы беседы"}</p>
 <section>{members.filter((p,i)=>!i||can("promote")||g.admins?.[p.id]).map(p=>{
  const staff=g.admins?.[p.id]
  const creator=p.id===members[0].id
  return <button key={p.id} className="gp-row" disabled={creator||!can("promote")||p.id===me||!!staff&&!owner} onClick={e=>select({id:p.id,promote:true,bounds:e.currentTarget.getBoundingClientRect()})}>
  {person(p)}{creator?<em>владелец</em>:staff?<em>админ</em>:<RiArrowRightSLine/>}</button>
 })}</section></>}
 {page==="ban"&&<><p>Заблокированные</p><section>{!g.banned.length&&<p>Список пуст</p>}{g.banned.map(p=><button key={p.id} className="gp-row" onClick={()=>update("unban",{userId:p.id})}>{person(p)}<small>Разблокировать</small></button>)}</section><p>Участники</p><section>{members.slice(1).filter(p=>p.id!==me&&(owner||!g.admins?.[p.id])).map(p=><button key={p.id} className="gp-row" onClick={()=>{if(confirm("Заблокировать "+p.name+" и удалить из беседы?"))void update("ban",{userId:p.id})}}>{person(p)}<small className="text-danger">Заблокировать</small></button>)}</section></>}
 </fieldset>
 {target&&active&&<MemberMenu target={target} p={active} group={g} me={me} close={()=>select(null)} exit={onClose} profile={()=>profile(active.id)} save={update}/>}
 </div></dialog>
}

function Candidates({query,skip,picked,toggle}:{query:string;skip:VibexPersonDto[];picked:string[];toggle:(id:string)=>void}){
 const term=query.trim().replace(/^@/,"").toLocaleLowerCase()
 const chats=useContactQuery({queryKey:["vibex","contacts"],queryFn:()=>api.get<VibexPersonDto[]>("/api/vibex/contacts"),refetchOnMount:"always"})
 const people=usePeople(term)
 const contacts=new Map<string,VibexPersonDto>()
 for(const p of chats.data||[])contacts.set(p.id,p)
 if(term)for(const p of people.data||[])contacts.set(p.id,p)
 const list=[...contacts.values()].filter(p=>!skip.some(x=>x.id===p.id)&&
  (p.name+" "+p.handle+" "+p.address).toLocaleLowerCase().includes(term)).sort((a,b)=>a.name.localeCompare(b.name,"ru"))
 const letter=(p:VibexPersonDto)=>p.name[0]?.toUpperCase()||"#"
 return <div className="gp-contacts">
  {chats.isError&&<button className="p-3 text-primary" onClick={()=>chats.refetch()}>Повторить загрузку контактов</button>}
  {!list.length&&(chats.isPending||query&&people.isFetching?<Spinner/>:<p className="p-4 text-text-secondary">{query?"Никого не нашли":"Нет новых контактов. Найдите человека по имени или @нику."}</p>)}
  {list.map((p,i)=><div key={p.id}>
   {(!i||letter(list[i-1]!)!==letter(p))&&<small id={"people-"+letter(p)} className="pl-3 text-text-secondary">{letter(p)}</small>}
   <button className="gp-row" aria-pressed={picked.includes(p.id)} onClick={()=>toggle(p.id)}>
    <span className={"size-6 shrink-0 rounded-full border border-border "+(picked.includes(p.id)?"bg-primary text-white":"")}>{picked.includes(p.id)&&<RiCheckLine size={21}/>}</span>
    <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={40}/>
    <span className="min-w-0 truncate">{p.name}<small className="block">{p.presence?.state==="online"?"в сети":p.address}</small></span>
   </button>
  </div>)}
  <aside>{[...new Set(list.map(letter))].map(l=><button key={l} onClick={()=>document.getElementById("people-"+l)?.scrollIntoView({block:"center"})}>{l}</button>)}</aside>
 </div>
}
