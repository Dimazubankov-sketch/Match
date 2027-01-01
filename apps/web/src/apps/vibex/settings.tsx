import {MemorySettings} from "./memory"
import {RiDatabase2Fill} from "@remixicon/react"
import {Membership} from "./subscriptions"
import {useChats} from "./data"
import {RiGiftFill,RiVipCrownFill} from "@remixicon/react"

import {RiEqualizerLine} from "@remixicon/react"
import {useVibex as useOptions} from "./store"
import {Legal} from "./legal"
import {StoryArchive} from "./stories"
import {RiInformationFill,RiArchiveFill,RiCalendarLine} from "@remixicon/react"
import {AppearanceSettings} from "./appearance"
import {words,Languages} from "./languages"
import {RiPaletteFill,RiGlobalFill} from "@remixicon/react"
import {useState,useEffect} from "react"
import {Devices,useDevices} from "./devices"
import {RiArrowLeftSLine,RiArrowRightSLine,RiDeviceFill,RiUser3Fill} from "@remixicon/react"
import {HandleForm,AccountAccess} from "./auth-screen"
import type { ReactNode } from "react";
import { RiChat3Line, RiImageFill, RiLockFill, RiNotification3Fill, RiUserForbidLine } from "@remixicon/react";
import type { VibexAudience, VibexSettings } from "@voidex/shared";
import { VibexAvatar as Avatar } from "@/brand/brand";
import { cx } from "@/lib/cx";
import { toast } from "@/ui/overlays";
import { useT, type MessageKey } from "@/lib/i18n";
import { Skeleton, Switch } from "@/ui/controls";
import { useProfile, useUpdateSettings, useVibexMe } from "./data";

/**
 * Vibex Settings (Step 2.3) — Vibex's own screen, not VOIDEX Settings. Every
 * switch is a real, server-side setting that the Vibex service enforces:
 * who can write to me, who sees my profile and posts, read receipts, blocked
 * people; which Vibex notifications reach the Notification Center; media.
 */
export function VibexSettingsScreen() {
  const t = useT();
  const me = useVibexMe();
  const update = useUpdateSettings();
  const choose=useOptions(s=>s.showInterests)
  const page=useOptions(s=>s.settingsPage), select=useOptions(s=>s.selectSettings)
  const interests=useOptions(s=>s.interests)
  const archive=page==="archive"
  useEffect(()=>{
    if(!page&&!interests)return
    let start:{x:number;y:number;id:number}|undefined
    const reset=()=>{start=undefined}
    const down=(e:TouchEvent)=>{
      reset()
      if(e.touches.length!==1||(e.target as Element).closest("input,textarea,select,[contenteditable=true],[role=slider],.overflow-x-auto"))return
      const t=e.touches[0]
      start={x:t.clientX,y:t.clientY,id:t.identifier}
    }
    const move=(e:TouchEvent)=>{
      if(!start||e.touches.length!==1)return reset()
      const dx=e.touches[0].clientX-start.x,dy=Math.abs(e.touches[0].clientY-start.y)
      if(Math.max(Math.abs(dx),dy)<9)return
      if(dx<dy*1.3||dx<0)return reset()
      if(e.cancelable)e.preventDefault()
    }
    const end=(e:TouchEvent)=>{
      const origin=start
      reset()
      if(!origin||e.touches.length)return
      const point=e.changedTouches[0],dx=point.clientX-origin.x
      if(point.identifier!==origin.id||dx<48||dx<1.4*Math.abs(point.clientY-origin.y))return
      if(e.cancelable)e.preventDefault()
      if(interests)choose(false)
      else select("")
    }
    window.addEventListener("touchstart",down,{capture:true,passive:true})
    window.addEventListener("touchmove",move,{capture:true,passive:false})
    window.addEventListener("touchend",end,{capture:true,passive:false})
    window.addEventListener("touchcancel",reset,true)
    return ()=>{
      window.removeEventListener("touchstart",down,true)
      window.removeEventListener("touchmove",move,true)
      window.removeEventListener("touchend",end,true)
      window.removeEventListener("touchcancel",reset,true)
    }
  },[page,interests,choose,select])
  const account=me.data as any
  const devices=useDevices();
  const w=words()
  const s = me.data?.settings;
  if (!s) return <Skeleton className="h-80 rounded-2xl" />;
  const privacy = (patch: Partial<VibexSettings["privacy"]>) => update.mutate({ privacy: patch });
  const notify = (patch: Partial<VibexSettings["notifications"]>) => update.mutate({ notifications: patch });
  const media = (patch: Partial<VibexSettings["media"]>) => update.mutate({ media: patch });

  const sections=[
    ["profile",w[0]==="Устройства"?"Мой профиль":t("vibex.nav.myPage"),RiUser3Fill,"#9460ea"],
    ["appearance",w[1],RiPaletteFill,"#8e64e8"],
    ["interests","Интересы и мэтчи",RiEqualizerLine,"#8754eb"],
    ["language",w[2],RiGlobalFill,"#3192db"],
    ["devices",w[0],RiDeviceFill,"#eea235"],
    ["notifications",t("vibex.settings.notifications"),RiNotification3Fill,"#f16a62"],
    ["privacy",t("vibex.settings.privacy"),RiLockFill,"#8d90a4"],
    ["media",t("vibex.settings.media"),RiImageFill,"#4799ef"],
    ["memory","Память",RiDatabase2Fill,"#30be84"],
    ["archive","Архив историй",RiArchiveFill,"#8761db"],
    ["info","Информация",RiInformationFill,"#737787"],
    ["paid","Платный профиль",RiVipCrownFill,"#8754eb"],
    ["gift","Подарить подарок",RiGiftFill,"#7224f5"]
  ] as const;
  const hints:Record<typeof sections[number][0],string>={
    profile:"Имя, короткое имя и данные аккаунта",appearance:"Тема, фон чатов и иконка приложения",
    interests:"Темы ленты и подбор людей по интересам",language:"Язык интерфейса Match",
    devices:"Активные сеансы и управление входом",notifications:"Сообщения и события в Match",
    privacy:"Кто может общаться с вами и видеть ваши данные",media:"Загрузка и воспроизведение медиа",
    memory:"Размер кэша и очистка временных файлов",archive:"Ваши прошлые истории",
    info:"Условия использования и конфиденциальность",paid:"Цена подписки и доход от публикаций",
    gift:"Подарите Match Premium собеседнику"
  }
  const row=([id,title,Icon,color]:typeof sections[number])=>(
    <button key={id} onClick={()=>id==="interests"?choose(true):select(id)} className="settings-entry">
      <span className="settings-symbol" style={{backgroundColor:color}}><Icon size={21}/></span>
      <span className="flex-1 font-semibold">{title}<small>{hints[id]}</small></span>
      <span className="text-text-tertiary">{id==="devices"?devices.data?.length:null}</span>
      <RiArrowRightSLine className="size-5 text-text-tertiary"/>
    </button>
  );
  return (
    <div className="flex flex-col gap-4" data-testid="vibex-settings">
      {!page||archive?<><div className="flex flex-col items-center gap-1 py-4">
        <Avatar name={me.data!.person.name} userId={me.data!.person.id} version={me.data!.person.avatarVersion} size={78}/>
        <h2 className="mt-2 text-xl font-semibold">{me.data!.person.name}</h2>
        <p className="text-sm text-text-secondary">@{me.data!.person.handle}</p>
      </div>
      <section className="overflow-hidden rounded-3xl bg-surface">{row(sections[0])}</section>
      <section className="overflow-hidden rounded-3xl bg-surface">{sections.slice(1,-2).map(row)}</section>
      <section className="overflow-hidden rounded-3xl bg-surface">{sections.slice(-2).map(row)}</section></>:
      <div className="relative flex min-h-12 items-center justify-center">
        <button className="absolute left-0 grid size-11 place-items-center rounded-full bg-surface shadow-sm" aria-label="Назад" onClick={()=>select("")}><RiArrowLeftSLine/></button>
        <h2 className="mx-12 text-center font-semibold">{sections.find(x=>x[0]===page)?.[1]}</h2>
      </div>}
      <StoryArchive open={archive} onClose={()=>select("")}/>
      {page==="paid"&&<PaidSettings uid={me.data!.person.id}/>}
      {page==="gift"&&<GiftRecipients uid={me.data!.person.id}/>}
      {page==="info"&&<section className="rounded-3xl bg-surface px-4 [&_.legal]:m-0">
        <Legal settings/>
      </section>}
      {page==="memory"&&<MemorySettings/>}
      {page==="devices"&&<Devices/>}
      {page==="appearance"&&<AppearanceSettings/>}
      {page==="language"&&<Languages/>}
      {page==="profile"&&<section className="profile-details"><div className="profile-banner"><Avatar name={me.data!.person.name} userId={me.data!.person.id} version={me.data!.person.avatarVersion} size={76}/><strong>{me.data!.person.name}</strong><span>@{me.data!.person.handle}</span></div><HandleForm key={me.data!.person.handle} profile={{name:me.data!.person.name,handle:me.data!.person.handle,changeAfter:(me.data as any).changeAfter}}/><AccountAccess birthday={(me.data as any).birthday} phone={(me.data as any).phone}/>
      <div className="flex items-center gap-3 rounded-3xl bg-surface p-4"><RiCalendarLine/>Дата присоединения
      <span className="ml-auto text-sm text-text-secondary">{account.joinedAt?new Date(account.joinedAt).toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"}):"Нет данных"}</span></div></section>}
      {page==="privacy"&&
      <Group icon={<RiLockFill />} title={t("vibex.settings.privacy")}>
        <Choice<VibexAudience>
          label={t("vibex.settings.whoMessages")}
          value={s.privacy.messages}
          options={[
            ["everyone", "vibex.settings.everyone"],
            ["followers", "vibex.settings.followers"],
            ["nobody", "vibex.settings.nobody"],
          ]}
          onChange={(messages) => privacy({ messages })}
          testId="vs-messages"
        />
        <Choice<"everyone" | "followers">
          label={t("vibex.settings.whoProfile")}
          value={s.privacy.profile}
          options={[
            ["everyone", "vibex.settings.everyone"],
            ["followers", "vibex.settings.followers"],
          ]}
          onChange={(profile) => privacy({ profile })}
          testId="vs-profile"
        />
        <Choice<"everyone" | "followers">
          label={t("vibex.settings.whoPosts")}
          value={s.privacy.posts}
          options={[
            ["everyone", "vibex.settings.everyone"],
            ["followers", "vibex.settings.followers"],
          ]}
          onChange={(posts) => privacy({ posts })}
          testId="vs-posts"
        />
        <Toggle label={t("vibex.settings.readReceipts")} checked={s.privacy.readReceipts} onChange={(readReceipts) => privacy({ readReceipts })} testId="vs-receipts" />
        {/* Update 2 · C3: who sees my presence (enforced by the server: «nobody» shows «был(а) недавно» to all). */}
        <Choice<"everyone" | "nobody">
          label={t("vibex.settings.presence")}
          value={s.privacy.presence ?? "everyone"}
          options={[
            ["everyone", "vibex.settings.everyone"],
            ["nobody", "vibex.settings.nobody"],
          ]}
          onChange={(presence) => privacy({ presence, ...(presence==="nobody"?{alwaysOnline:false}:{}) })}
          testId="vs-presence"
        />
        {me.data?.person.premium&&<Toggle label="Всегда в сети" checked={!!s.privacy.alwaysOnline} onChange={alwaysOnline=>privacy({alwaysOnline,presence:alwaysOnline?"everyone":s.privacy.presence})} testId="vs-online" />}

        <Blocked ids={s.privacy.blocked} onUnblock={(id) => privacy({ blocked: s.privacy.blocked.filter((x) => x !== id) })} />
      </Group>}

      {page==="notifications"&&<Group icon={<RiNotification3Fill />} title={t("vibex.settings.notifications")}>
        <Toggle label={t("vibex.settings.nMessages")} checked={s.notifications.messages} onChange={(messages) => notify({ messages })} testId="vs-n-messages" />
        <Toggle label={t("vibex.settings.nComments")} checked={s.notifications.comments} onChange={(comments) => notify({ comments })} testId="vs-n-comments" />
        <Toggle label={t("vibex.settings.nLikes")} checked={s.notifications.likes} onChange={(likes) => notify({ likes })} testId="vs-n-likes" />
        <Toggle label={t("vibex.settings.nFollows")} checked={s.notifications.follows} onChange={(follows) => notify({ follows })} testId="vs-n-follows" />
      </Group>}

      {page==="media"&&<Group icon={<RiImageFill />} title={t("vibex.settings.media")}>
        <Toggle label={t("vibex.settings.autoplay")} checked={s.media.autoplay} onChange={(autoplay) => media({ autoplay })} testId="vs-autoplay" />
        <Choice<"auto" | "high" | "saver">
          label={t("vibex.settings.quality")}
          value={s.media.quality}
          options={[
            ["auto", "vibex.settings.qualityAuto"],
            ["high", "vibex.settings.qualityHigh"],
            ["saver", "vibex.settings.qualitySaver"],
          ]}
          onChange={(quality) => media({ quality })}
          testId="vs-quality"
        />
      </Group>}
    </div>
  );
}

function Group({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl bg-surface">
      <h2 className="sr-only flex items-center gap-2 px-4 pb-1 pt-3.5 text-[13px] font-semibold uppercase tracking-wide text-text-tertiary [&_svg]:size-4">
        {icon}
        {title}
      </h2>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

function Toggle({ label, hint, checked, onChange, testId }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3" data-testid={testId} data-checked={checked || undefined}>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] text-text">{label}</span>
        {hint && <span className="block text-[12.5px] text-text-tertiary">{hint}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function Choice<V extends string>({ label, value, options, onChange, testId }: { label: string; value: V; options: [V, MessageKey][]; onChange: (v: V) => void; testId: string }) {
  const t = useT();
  return <label className="privacy-row" data-testid={testId}><span>{label}</span>
  <select value={value} onChange={e=>onChange(e.target.value as V)} aria-label={label}>
  {options.map(([v,key])=><option key={v} value={v}>{t(key)}</option>)}</select></label>
}

function Blocked({ ids, onUnblock }: { ids: string[]; onUnblock: (id: string) => void }) {
  const t = useT();
  return (
    <div className="px-4 py-3" data-testid="vs-blocked">
      <div className="flex items-center gap-2 text-[14.5px] text-text">

        <span className="flex-1">{t("vibex.settings.blocked")}</span>
        <span className="text-[13px] text-text-tertiary">{ids.length}</span>
      </div>
      {ids.length ? (
        <div className="mt-2 flex flex-col gap-1">
          {ids.map((id) => (
            <BlockedRow key={id} id={id} onUnblock={() => onUnblock(id)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function BlockedRow({ id, onUnblock }: { id: string; onUnblock: () => void }) {
  const t = useT();
  const p = useProfile(id);
  const person = p.data?.person;
  return (
    <div className="flex items-center gap-2.5 rounded-xl px-1 py-1.5">
      {person ? <Avatar name={person.name} userId={person.id} version={person.avatarVersion} size={30} /> : <span className="size-[30px] rounded-full skeleton" />}
      <span className="min-w-0 flex-1 truncate text-[14px]">{person?.name ?? ""}</span>
      <button type="button" onClick={onUnblock} className="rounded-full px-3 py-1 text-[13px] font-medium text-primary hover:bg-primary/10" data-testid="vs-unblock">
        {t("vibex.settings.unblock")}
      </button>
    </div>
  );
}

function PaidSettings({uid}:{uid:string}){
  const profile=useProfile(uid)
  if(profile.isError)return <button onClick={()=>profile.refetch()}>Не удалось загрузить профиль. Повторить</button>
  return profile.data?.me?<Membership profile={profile.data}/>:<p>Загрузка…</p>
}

function GiftRecipients({uid}:{uid:string}){
  const chats=useChats()
  const [query,setQuery]=useState("")
  const gift=useOptions(s=>s.showGift)
  if(chats.isError)return <button onClick={()=>chats.refetch()}>Не удалось загрузить чаты. Повторить</button>
  if(!chats.data)return <p>Загрузка…</p>
  const recipients=chats.data.filter(c=>c.kind==="direct"&&c.peer&&!c.peer.bot&&!c.blocked&&c.peer.id!==uid&&c.lastMessage)
  const matches=recipients.filter(({peer})=>(peer!.name+" @"+peer!.handle).toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <input type="search" aria-label="Поиск собеседника" placeholder="Имя или @ник" className="w-full rounded-2xl bg-surface px-4 py-3" value={query} onChange={e=>setQuery(e.target.value)}/>
    <section className="divide-y divide-border overflow-hidden rounded-3xl bg-surface">
      {matches.map(c=>{
        const p=c.peer!
        return <button key={c.id} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-secondary" onClick={()=>gift({id:c.id,name:p.name})}>
          <Avatar name={p.name} userId={p.id} version={p.avatarVersion} size={44}/>
          <span className="min-w-0 flex-1"><strong className="block truncate">{p.name}</strong><small className="block truncate text-text-secondary">@{p.handle}</small></span>
          <RiArrowRightSLine className="size-5 text-text-tertiary"/>
        </button>
      })}
      {!matches.length&&<p className="p-5 text-center text-text-secondary">{recipients.length?"Никого не нашли":"Здесь появятся собеседники из личных чатов"}</p>}
    </section>
  </>
}
