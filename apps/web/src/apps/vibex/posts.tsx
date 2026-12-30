import {RiArrowGoBackLine,RiArrowGoForwardLine} from "@remixicon/react"
import {RiArticleLine} from "@remixicon/react"
import {ArticleCard,ArticleLibrary} from "./articles"
import type {ArticleDraft} from "@voidex/shared"
import {RiFlagLine,RiFlagFill} from "@remixicon/react"
import {queryClient} from "@/lib/query"
import {useVibexMe,vk} from './data'
import {Badges,ContentNotices,type Notices} from "./content-notices"
import {Poll,PollEditor,ready,newPoll} from "./poll"
import {Schedule} from "./schedule"
import {RiCalendarScheduleLine,RiListRadio} from "@remixicon/react"
import {Mentions,highlighted} from "./mentions"
import {RiAddCircleLine} from "@remixicon/react"
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  RiBookmarkFill,
  RiBookmarkLine,
  RiChat1Line,
  RiCloseLine,
  RiDeleteBinLine,
  RiEyeOffLine,
  RiFlagLine,
  RiHeart3Fill,
  RiHeart3Line,
  RiImageAddLine,
  RiAttachment2,
  RiLinkM,
  RiMoreFill,
  RiPencilLine,
  RiRepeat2Line,
  RiEyeLine,
} from "@remixicon/react";
import { VIBEX_FILES_MAX, VIBEX_POST_IMAGE_TYPES, VIBEX_POST_VIDEO_TYPES, VIBEX_POST_MAX, detectLanguage, type VibexFileDto, type VibexPersonDto, type VibexPostDto } from "@voidex/shared";
import { VibexAvatar as Avatar } from "@/brand/brand";
import { cx } from "@/lib/cx";
import { errorMessage } from "@/lib/errors";
import { formatRelative, useLanguage, useT } from "@/lib/i18n";
import { api } from "@/lib/api";
import { Button, EmptyState, IconButton, Skeleton, Spinner } from "@/ui/controls";
import { ConfirmDialog, MenuList, Popover, Sheet, toast, usePopover, type MenuItem } from "@/ui/overlays";
import {
  checkVibexFile,
  filesApi,
  postLink,
  reportPost,
  translatePost,
  useCreatePost,
  useDeletePost,
  useEditPost,
  useHidePost,
  usePostAction,
  useRepost,
} from "./data";
import { MediaGrid, PostFiles, VibexImage, VibexVideoTile } from "./media";
import { AttachSourceSheet } from "@/os/share/attach-source";
import { useVibexSelf } from "./vibex-session";
import { useVibex } from "./store";

// ------------------------------------------------------------------ pieces

/** Voyzen header line: avatar, name, then email · time (· edited). */
function PersonLine({ person, at, edited, note, size = 44 }: { person: VibexPersonDto; at: string; edited?: boolean; note?: string; size?: number }) {
  const t = useT();
  const lang = useLanguage();
  const push = useVibex((s) => s.push);
  const open = () => push({ kind: "person", id: person.id });
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <button type="button" onClick={open} className="shrink-0 rounded-full" aria-label={person.name} data-testid="post-author">
        <Avatar name={person.name} userId={person.id} version={person.avatarVersion} size={size} />
      </button>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="flex min-w-0 items-baseline gap-1.5 text-[15px] leading-tight text-text">
          <button type="button" onClick={open} className="truncate font-semibold hover:underline">
            {person.name}
          </button>
          {note && <span className="shrink-0 text-[14px] text-text-secondary">{note}</span>}
        </p>
        <p className="mt-0.5 truncate text-[12px] text-text-secondary" data-testid="post-meta">
          {person.address} · {formatRelative(at, lang)}
          {edited && ` · ${t("vibex.post.edited")}`}
        </p>
      </div>
    </div>
  );
}

/** Text with Voyzen's "Translate" link — only when the post isn't in my language already. */
function PostText({ post }: { post: VibexPostDto }) {
  const t = useT();
  const lang = useLanguage();
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!post.text) return null;
  const source = detectLanguage(post.text);
  const canTranslate = false; // No external translation provider in the demo.
  const toggle = async () => {
    if (shown !== null) return setShown(null);
    setBusy(true);
    try {
      const r = await translatePost(post.id);
      setShown(r.text);
    } catch (e) {
      toast({ title: t("vibex.post.translateFailed"), body: errorMessage(t, e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="px-4 pb-3">
      <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-text" data-selectable data-testid="post-text">
        {highlighted(shown ?? post.text)}
      </p>
      {canTranslate && (
        <button type="button" onClick={toggle} disabled={busy} className="mt-1 text-[14px] font-medium text-primary hover:underline disabled:opacity-60" data-testid="post-translate">
          {busy ? t("vibex.post.translating") : shown !== null ? t("vibex.post.showOriginal") : t("vibex.post.translate")}
        </button>
      )}
    </div>
  );
}

/** Step 2.5: Vibex's own share mark — a post handed on to others (linked circles), not an arrow. */
export function ShareGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden data-testid="share-glyph">
      <circle cx="17.5" cy="5.5" r="2.6" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="6.5" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.5" cy="18.5" r="2.6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.8 10.7 15.2 6.8M8.8 13.3l6.4 3.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Icon + number, nothing else: every column the same width, the number always shown (also 0). */
function ActionButton({
  icon,
  aria,
  count,
  onClick,
  active,
  activeClass = "text-primary",
  testId,
  pressed,
}: {
  icon: ReactNode;
  aria: string;
  count: number;
  onClick: () => void;
  active?: boolean;
  activeClass?: string;
  testId: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={`${aria}: ${count}`}
      title={aria}
      className={cx(
        "flex h-10 min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 rounded-xl px-1 text-[14px] font-medium leading-none transition-colors hover:bg-surface-secondary active:bg-surface-hover",
        active ? activeClass : "text-text-secondary",
      )}
      data-testid={testId}
    >
      <span className="flex shrink-0">{icon}</span>
      <span className="min-w-[1.5ch] text-left tabular-nums" data-testid={`${testId}-count`}>
        {formatCount(count)}
      </span>
    </button>
  );
}

/** 999 → "999", 1200 → "1.2K" (compact, locale-aware). */
function formatCount(n: number) {
  return n < 1000 ? String(n) : new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/**
 * Like · comment · share — icons with real counts from the server (0 too),
 * equal columns; views (unique signed-in viewers) sit apart on the right.
 * Always about the original post.
 */
export function PostActions({ post }: { post: VibexPostDto }) {
  const t = useT();
  const action = usePostAction();
  const share = useVibex((s) => s.share);
  const comment = useVibex((s) => s.openComments);
  return (
    <div className="flex h-[52px] items-center gap-1 px-2" data-testid="post-actions">
      <div className="flex min-w-0 flex-[3] items-center gap-1">
        <ActionButton
          icon={
            <motion.span key={String(post.liked)} initial={post.liked ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 16 }} className="flex">
              {post.liked ? <RiHeart3Fill className="size-5" /> : <RiHeart3Line className="size-5" />}
            </motion.span>
          }
          count={post.likes}
          aria={t("vibex.post.like")}
          active={post.liked}
          activeClass="text-[#e0457b]"
          pressed={post.liked}
          onClick={() => action.mutate({ post, action: post.liked ? "unlike" : "like" })}
          testId="post-like"
        />
        <ActionButton icon={<RiChat1Line className="size-5" />} count={post.comments} aria={t("vibex.post.comment")} onClick={() => comment(post.id)} testId="post-comment" />
        <ActionButton
          icon={<ShareGlyph className="size-5" />}
          count={post.shares ?? post.reposts}
          aria={t("vibex.post.share")}
          active={post.reposted}
          onClick={() => share(post)}
          testId="post-share"
        />
      </div>
      <button type="button" data-testid="post-bookmark" aria-pressed={post.bookmarked}
        aria-label={t(post.bookmarked?"vibex.post.unbookmark":"vibex.post.bookmark")}
        className="grid h-10 flex-1 place-items-center rounded-xl text-text-secondary transition active:scale-90 aria-pressed:text-primary"
        onClick={()=>action.mutate({post,action:post.bookmarked?"unbookmark":"bookmark"})}>
        {post.bookmarked?<RiBookmarkFill className="size-5"/>:<RiBookmarkLine className="size-5"/>}
      </button>
    </div>
  );
}

/**
 * "…" on a post — Voyzen's set: copy link; mine: edit, delete; someone
 * else's: not interested, report. Plus bookmarks (VOIDEX history) and, on my
 * repost, taking it off my page.
 */
export function PostMenu({ post, wrapper }: { post: VibexPostDto; wrapper?: VibexPostDto }) {
  const t = useT();
  const pop = usePopover();
  const del = useDeletePost();
  const repost = useRepost();
  const hide = useHidePost();
  const action = usePostAction();
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const items: MenuItem[] = [
    {
      id: "copy-link",
      label: t("vibex.share.copyLink"),
      icon: <RiLinkM className="size-5" />,
      onSelect: () => {
        void navigator.clipboard?.writeText(postLink(post.id)).catch(() => undefined);
        toast({ title: t("vibex.share.copied"), tone: "success" });
      },
    },
  ];
  if (wrapper?.mine) {
    items.push({ id: "unrepost", label: t("vibex.post.undoRepost"), icon: <RiRepeat2Line className="size-5" />, onSelect: () => repost.mutate({ id: post.id, on: false }) });
  } else if (post.mine) {
    items.push({ id: "edit-post", label: t("vibex.post.edit"), icon: <RiPencilLine className="size-5" />, onSelect: () => setEditing(true) });
    items.push({ id: "delete-post", label: t("vibex.post.delete"), icon: <RiDeleteBinLine className="size-5" />, danger: true, onSelect: () => setConfirm(true) });
  }
  if (!post.mine) {
    items.push({
      id: "not-interested",
      label: t("vibex.post.notInterested"),
      icon: <RiEyeOffLine className="size-5" />,
      onSelect: () => hide.mutate(post.id, { onSuccess: () => toast({ title: t("vibex.post.hidden") }) }),
    });
    items.push({ id: "report", label: t("vibex.post.report"), icon: <RiFlagLine className="size-5" />, danger: true, onSelect: () => setReporting(true) });
  }
  return (
    <>
      <IconButton ref={pop.anchor} label={t("vibex.post.more")} size="sm" onClick={pop.toggle} data-testid="post-menu" className="text-text-tertiary">
        <RiMoreFill className="size-5" />
      </IconButton>
      <Popover open={pop.open} onClose={pop.close} anchor={pop.anchor} width={250}>
        <MenuList items={items} onDone={pop.close} />
      </Popover>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t("vibex.post.deleteConfirm")}
        message={t("vibex.post.deleteHint")}
        confirmLabel={t("common.remove")}
        danger
        loading={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(post.id);
            setConfirm(false);
            toast({ title: t("vibex.post.deleted") });
          } catch (e) {
            toast({ title: errorMessage(t, e), tone: "danger" });
          }
        }}
      />
      {editing && <EditPostSheet post={post} onClose={() => setEditing(false)} />}
      <ReportSheet postId={post.id} open={reporting} onClose={() => setReporting(false)} />
    </>
  );
}

type Fold=VibexPostDto["fold"]
function foldSize(f:Fold){return f?f.title.length+f.body.length:0}
function validFold(f:Fold){return !f||!!(f.title.trim()&&f.body.trim())}
function FoldEditor({value:f,set,room}:{value:Fold;set:(f:Fold)=>void;room:number}){
 if(!f)return <button className="my-2 flex items-center gap-2 text-sm font-medium text-primary" onClick={()=>set({title:"",body:""})}>＋ Сворачиваемый блок</button>
 return <div className="my-2 rounded-xl bg-primary/5 p-3">
  <div className="flex gap-2"><span>⌄</span><input className="min-w-0 flex-1 font-semibold outline-none" placeholder="Заголовок блока" value={f.title} maxLength={Math.max(0,Math.min(140,room-f.body.length))} onChange={e=>set({...f,title:e.target.value})}/>
   <button aria-label="Удалить блок" onClick={()=>set(null)}>✕</button></div>
  <textarea className="mt-2 w-full outline-none" placeholder="Скрытый текст" value={f.body} maxLength={Math.max(0,room-f.title.length)} onChange={e=>set({...f,body:e.target.value})}/>
 </div>
}
function FoldText({fold}:{fold:Fold}){
 if(!fold)return null
 return <details className="mx-4 mb-3 break-words" onClick={e=>e.stopPropagation()}>
  <summary className="cursor-pointer font-semibold">{fold.title}</summary>
  <div className="whitespace-pre-wrap pl-4 pt-1">{fold.body}</div>
 </details>
}
function EditPostSheet({ post, onClose }: { post: VibexPostDto; onClose: () => void }) {
  const maxText=useVibexMe().data?.person.premium?6000:VIBEX_POST_MAX
  const t = useT();
  const edit = useEditPost();
  const [text, setText] = useState(post.text);
  const [fold,setFold]=useState(post.fold)
  const can = (text.trim().length > 0 || post.media.length > 0 || !!fold || !!post.article) && (text !== post.text || fold!==post.fold) && validFold(fold) && text.length+foldSize(fold)<=maxText && !edit.isPending;
  const save = async () => {
    try {
      await edit.mutateAsync({ id: post.id, text,fold });
      onClose();
    } catch (e) {
      toast({ title: errorMessage(t, e), tone: "danger" });
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={t("vibex.post.edit")}
      width={560}
      testId="post-edit"
      footer={
        <>
          <span className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button onClick={save} disabled={!can} loading={edit.isPending} data-testid="post-edit-save">
            {t("common.save")}
          </Button>
        </>
      }
    >
      <textarea
        autoFocus
        value={text}
        maxLength={Math.max(0,maxText-foldSize(fold))}
        onChange={(e) => setText(e.target.value)}
        className="min-h-[140px] w-full resize-none bg-transparent text-[16px] leading-[1.45] outline-none"
        data-testid="post-edit-text"
      />
      <FoldEditor value={fold} set={setFold} room={maxText-text.length}/>
    </Sheet>
  );
}

function ReportSheet({ postId, open, onClose }: { postId: string; open: boolean; onClose: () => void }) {
  const t = useT();
  const send = async (reason: "spam" | "abuse" | "other") => {
    try {
      await reportPost(postId, reason);
      toast({ title: t("vibex.post.reportThanks"), tone: "success" });
      onClose();
    } catch (e) {
      toast({ title: errorMessage(t, e), tone: "danger" });
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={t("vibex.post.report")} width={420} testId="post-report">
      <div className="overflow-hidden rounded-2xl border border-border">
        {(["spam", "abuse", "other"] as const).map((r) => (
          <button key={r} type="button" onClick={() => void send(r)} className="flex h-12 w-full items-center px-4 text-left text-[15px] hover:bg-surface-secondary [&:not(:last-child)]:border-b" data-testid={`report-${r}`}>
            {t(`vibex.report.${r}`)}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function UnavailablePost({ className }: { className?: string }) {
  const t = useT();
  return (
    <div className={cx("rounded-2xl border border-dashed border-border-strong px-4 py-5 text-center", className)} data-testid="post-unavailable">
      <div className="text-[15px] font-semibold text-text-secondary">{t("vibex.post.unavailable")}</div>
      <div className="mt-0.5 text-[13px] text-text-tertiary">{t("vibex.post.unavailableHint")}</div>
    </div>
  );
}

/** The original inside a repost or a chat message (Voyzen's quoted post). */
export function NestedPost({ post, actions }: { post: VibexPostDto; actions?: boolean }) {
  const lang = useLanguage();
  const push = useVibex((s) => s.push);
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface" data-testid="nested-post" data-post-id={post.id}>
      <div className="flex items-center gap-2 px-3 pt-3">
        <button type="button" onClick={() => push({ kind: "person", id: post.author.id })} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <Avatar name={post.author.name} userId={post.author.id} version={post.author.avatarVersion} size={24} />
          <span className="truncate text-[13px] font-semibold text-text">{post.author.name}</span>
          <span className="shrink-0 text-[12px] text-text-tertiary">· {formatRelative(post.createdAt, lang)}</span>
        </button>
        {actions && <PostMenu post={post} />}
      </div>
      {post.text && (
        <p className="whitespace-pre-wrap break-words px-3 pb-2 pt-1.5 text-[14px] leading-relaxed text-text" data-selectable>
          {post.text}
        </p>
      )}
      {post.article&&<ArticleCard post={post}/>}
      {post.poll&&<Poll actions={<PostActions post={post}/>} poll={post.poll} url={"/api/vibex/posts/"+post.id+"/vote"}/>}
      {post.media.length > 0 && (
        <div className="flex flex-col gap-2 px-3 pb-3">
          <MediaGrid media={post.media} actions={<PostActions post={post} />} />
          <PostFiles media={post.media} />
        </div>
      )}
      <div className="px-3"><Badges value={post}/></div>
    </div>
  );
}

/** A post in the Voyzen layout: header, text (+ translate), media, ❤ · 💬 · Share. */
export function PostCard({ post }: { post: VibexPostDto }) {
  const t = useT();
  const shell = "overflow-hidden rounded-2xl border border-border bg-surface shadow-tile";
  // Step 2.5: a view counts once the post (the original, for a repost) was really on screen.
  const target = post.kind === "repost" ? post.repostOf : post;
  const seen = useSeen(target && !target.mine ? target.id : null,!!target?.paid);
  if (post.kind === "repost") {
    const orig = post.repostOf;
    return (
      <article ref={seen} className={shell} data-testid="post-card" data-kind="repost" data-post-id={post.id}>
        <div className="flex items-start gap-2 p-4 pb-3">
          <PersonLine person={post.author} at={post.createdAt} note={t("vibex.post.sharedBy")} />
          {orig && <PostMenu post={orig} wrapper={post} />}
        </div>
        <div className="px-4 pb-3">{orig ? <NestedPost post={orig} /> : <UnavailablePost />}</div>
        {orig && <PostActions post={orig} />}
      </article>
    );
  }
  return (
    <article ref={seen} className={shell} data-testid="post-card" data-kind="post" data-post-id={post.id}>
      <div className="flex items-start gap-2 p-4 pb-3">
        <PersonLine person={post.author} at={post.createdAt} edited={!!post.editedAt} />
        <PostMenu post={post} />
      </div>
      <PostText post={post} /><FoldText fold={post.fold}/>
      {post.article&&<ArticleCard post={post}/>}
      {post.poll&&<Poll actions={<PostActions post={post}/>} poll={post.poll} url={"/api/vibex/posts/"+post.id+"/vote"}/>}
      {post.media.length > 0 && (
        <div className="flex flex-col gap-2 px-4 pb-3">
          <MediaGrid media={post.media} actions={<PostActions post={post} />} />
          <PostFiles media={post.media} />
        </div>
      )}
      <div className="px-4"><Badges value={post}/></div>
      <PostActions post={post} />
    </article>
  );
}

// ------------------------------------------------------------------- views

/** One impression per visible card. Never charge for prefetch or a covered tab. */
function useSeen(id:string|null,paid:boolean){
 const [el,setEl]=useState<HTMLElement|null>(null)
 useEffect(()=>{
  if(!el||!id)return
  let timer:number|undefined
  let sent=false
  const check=()=>{
   if(document.hidden||sent)return
   const rect=el.getBoundingClientRect()
   const top=Math.max(0,rect.top),bottom=Math.min(innerHeight,rect.bottom)
   if(bottom-top<Math.min(rect.height,innerHeight)*.5)return
   if(!el.contains(document.elementFromPoint(rect.left+rect.width/2,(top+bottom)/2))){
    timer=window.setTimeout(check,1000)
    return
   }
   sent=true
   void api.post("/api/vibex/views",{postIds:[id],event:crypto.randomUUID()})
    .then(()=>{if(paid)void queryClient.invalidateQueries({queryKey:vk.feed})})
    .catch(()=>{})
  }
  const schedule=()=>{
   window.clearTimeout(timer)
   if(!sent&&!document.hidden)timer=window.setTimeout(check,1000)
  }
  const io=new IntersectionObserver(([entry])=>{
   window.clearTimeout(timer)
   if(entry.isIntersecting)schedule()
  },{threshold:[0,.1,.25,.5,.75,1]})
  io.observe(el)
  document.addEventListener("visibilitychange",schedule)
  return ()=>{window.clearTimeout(timer);io.disconnect();document.removeEventListener("visibilitychange",schedule)}
 },[el,id,paid])
 return setEl
}

// ------------------------------------------------------------------- lists

/** Infinite list of posts with skeletons, an empty state and "load more" on scroll. */
export function PostList({
  query,
  empty,
}: {
  query: { data?: { pages: { items: VibexPostDto[] }[] }; isPending: boolean; isError: boolean; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown; refetch: () => unknown };
  empty: ReactNode;
}) {
  const t = useT();
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (query.isError && !items.length) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-text-secondary">
        {t("error.generic")}
        <Button variant="secondary" size="sm" onClick={() => query.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
  if (!items.length) return <>{empty}</>;
  return (
    <div className="flex flex-col gap-3" data-testid="post-list">
      {items.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
      <LoadMore active={query.hasNextPage} loading={query.isFetchingNextPage} onMore={() => query.fetchNextPage()} />
    </div>
  );
}

export function LoadMore({ active, loading, onMore }: { active: boolean; loading: boolean; onMore: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && onMore(), { rootMargin: "400px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [active, onMore]);
  if (!active && !loading) return null;
  return (
    <div ref={ref} className="flex justify-center py-4 text-text-tertiary">
      <Spinner />
    </div>
  );
}

// ---------------------------------------------------------------- composer

type Pending = { key: string; file: File };

/** Inline "What's new?" box at the top of the feed / my page; opens the composer. */
export function ComposerPrompt() {
  const t = useT();
  const me = useVibexSelf()!;
  const compose = useVibex((s) => s.compose);
  return (
    <div className="flex items-center gap-2.5 rounded-[22px] border border-border/60 bg-surface p-2.5 shadow-tile" data-testid="feed-composer">
      <span className="shrink-0 rounded-full p-[3px] shadow-[0_0_0_1px_rgba(108,92,255,0.1),0_6px_16px_-8px_rgba(80,60,200,0.55)]">
        <Avatar name={`${me.firstName} ${me.lastName}`} userId={me.id} version={me.avatarVersion} size={38} />
      </span>
      <button type="button" onClick={() => compose(true)} className="flex h-12 min-w-0 flex-1 items-center rounded-[16px] bg-surface-secondary px-4 text-left text-[15px] text-text-tertiary transition hover:bg-surface-hover" data-testid="composer-prompt">
        <span className="truncate">{t("vibex.composer.placeholder")}</span>
      </button>
      <span className="h-7 w-px shrink-0 bg-border" aria-hidden />
      <button type="button" onClick={() => compose(true)} aria-label={t("vibex.newPost")} title={t("vibex.newPost")} className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary transition hover:bg-surface-hover" data-testid="feed-composer-new">
        <RiAddCircleLine className="size-7" />
      </button>
    </div>
  );
}

export function PostComposer() {
  const pro=useVibexMe().data?.person.premium
  const maxText=pro?6000:VIBEX_POST_MAX
  const t = useT();
  const open = useVibex((s) => s.composing);
  const compose = useVibex((s) => s.compose);
  const me = useVibexSelf()!;
  const create = useCreatePost();
  const articles=useVibex(s=>s.articles),showArticles=useVibex(s=>s.showArticles)
  const [noticeOpen,showNotices]=useState(false),[calendar,showCalendar]=useState(false)
  const initial={text:"",fold:null as Fold,media:[] as VibexFileDto[],docs:[] as VibexFileDto[],
    poll:null as ReturnType<typeof newPoll>|null,notices:{} as Notices,article:null as ArticleDraft|null,publishAt:null as number|null}
  type Entry=typeof initial
  const [{history,index},update]=useState({history:[initial],index:0})
  const {text,fold,media,docs,poll,notices,article,publishAt}=history[index]
  const seek=(i:number)=>update(prev=>({...prev,index:i}))
  function field<K extends keyof Entry>(key:K){
    return (value:React.SetStateAction<Entry[K]>)=>update(prev=>{
      const current=prev.history[prev.index]
      const next=typeof value==="function"?value(current[key]):value
      if(next===current[key])return prev
      const history=[...prev.history.slice(0,prev.index+1),{...current,[key]:next}].slice(-150)
      return {history,index:history.length-1}
    })
  }
  const setText=field("text"),setFold=field("fold"),setPoll=field("poll"),mark=field("notices")
  const setMedia=field("media"),setDocs=field("docs"),attach=field("article"),schedule=field("publishAt")
  const used=text.length+foldSize(fold)
  // Keep detached uploads available for undo until this composer is closed.
  const uploads=useRef(new Set<string>())
  const [pending, setPending] = useState<Pending[]>([]);
  const [source, setSource] = useState<"media" | "files" | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const room = Math.max(0, VIBEX_FILES_MAX - media.length - docs.length - pending.length);

  const reset = (published=false) => {
    const keep=new Set(published?[...media,...docs].map(x=>x.id):[])
    for(const id of uploads.current)if(!keep.has(id))void filesApi.discard(id).catch(()=>undefined)
    uploads.current=new Set()
    showNotices(false);showCalendar(false)
    update({history:[initial],index:0})
    setPending([])
  };
  const close = () => {
    reset();
    compose(false);
  };

  /** Media (photos / videos from VOIDEX Media or the device) → "post"; Files attachments → "postfile". */
  const add = async (files: FileList | File[] | null, purpose: "post" | "postfile" = "post") => {
    if (!files) return;
    const batch=uploads.current
    const list = [...files].slice(0, room);
    if([...list,...media,...docs,...pending.map(a=>a.file)].reduce((s,f)=>s+f.size,0)>(pro?4:1)*1024**3){toast({title:"За раз можно загрузить до "+(pro?4:1)+" ГБ"});return}
    for (const file of list) {
      const bad = checkVibexFile(file, purpose);
      if (bad) {
        toast({ title: t(`error.${bad}`), body: file.name, tone: "danger" });
        continue;
      }
      const key = `${file.name}-${Math.random()}`;
      setPending((p) => [...p, { key, file }]);
      try {
        const dto = await filesApi.upload(file, purpose);
        if(batch!==uploads.current){void filesApi.discard(dto.id).catch(()=>undefined);return}
        batch.add(dto.id)
        (purpose === "post" ? setMedia : setDocs)((m) => [...m, dto]);
      } catch (e) {
        toast({ title: errorMessage(t, e), body: file.name, tone: "danger" });
      } finally {
        setPending((p) => p.filter((x) => x.key !== key));
      }
    }
  };

  const canPublish = validFold(fold)&&used<=maxText&&(!poll||!!text.trim()&&ready(poll)) && (text.trim().length > 0 || media.length > 0 || docs.length > 0 || !!article || !!fold) && !pending.length && !create.isPending;
  const publish = async (when=publishAt) => {
    try {
      if(when&&when<=Date.now())return showCalendar(true)
      await create.mutateAsync({ fold,articleId:article?.id,articleRevision:article?.revision,...notices,paid:!!pro&&notices.paid,poll,publishAt:when,text, mediaIds: media.map((m) => m.id), fileIds: docs.map((d) => d.id) });
      if(when)toast({title:"Запланировано на "+new Date(when).toLocaleString("ru")})
      reset(true);
      compose(false);
    } catch (e) {
      toast({ title: errorMessage(t, e), tone: "danger" });
    }
  };

  return (
    <>
    {articles&&<ArticleLibrary fromPost={open} sync={drafts=>update(prev=>({...prev,history:prev.history.map(item=>({...item,article:drafts.find(a=>a.id===item.article?.id)??null}))}))} close={()=>showArticles(false)} attach={draft=>{attach(draft);showArticles(false);compose(true)}}/>}
    <Sheet
      open={open}
      onClose={close}
      title={<div className="flex items-center gap-2"><span className="mr-auto">{t("vibex.newPost")}</span>
       <button aria-label="Отменить действие" className="p-1 disabled:opacity-30" disabled={!index} onClick={()=>seek(index-1)}><RiArrowGoBackLine/></button>
       <button aria-label="Повторить действие" className="p-1 disabled:opacity-30" disabled={index===history.length-1} onClick={()=>seek(index+1)}><RiArrowGoForwardLine/></button>
      </div>}
      width={560}
      handleOnly={!!poll} testId="post-composer"
      footer={
        <>
          <input
            ref={input}
            type="file"
            className="hidden"
            multiple
            accept={[...VIBEX_POST_IMAGE_TYPES, ...VIBEX_POST_VIDEO_TYPES].join(",")}
            onChange={(e) => {
              void add(e.target.files);
              e.target.value = "";
            }}
            data-testid="composer-file"
          />
          {/* Step 2.9: MEDIA (VOIDEX Media or the device's photos / videos) and FILES (Files / ViCloud only). */}
          <IconButton label={t("vibex.composer.addPhoto")} onClick={() => setSource("media")} disabled={!room} data-testid="composer-media">
            <RiImageAddLine className="size-5" />
          </IconButton>
          <IconButton label={t("vibex.composer.addFile")} onClick={() => setSource("files")} disabled={!room} data-testid="composer-files">
            <RiAttachment2 className="size-5" />
          </IconButton>
          <IconButton label="Статьи" onClick={()=>showArticles(true)}><RiArticleLine className={article?"text-primary":""} size={20}/></IconButton>
          <IconButton label="Уведомления о контенте" onClick={()=>showNotices(true)}>{notices.ai||notices.paid?<RiFlagFill className="text-primary" size={20}/>:<RiFlagLine size={20}/>}</IconButton>
          <IconButton label="Опрос" onClick={()=>setPoll(poll?null:newPoll())}><RiListRadio className={poll?"text-primary":""} size={20}/></IconButton>
          <IconButton label="Запланировать публикацию" onClick={()=>showCalendar(true)}><RiCalendarScheduleLine size={20} className={publishAt?"text-primary":""}/></IconButton>
          <AttachSourceSheet
            open={source === "media"}
            onClose={() => setSource(null)}
            sources={["media", "device"]}
            onDevice={() => input.current?.click()}
            onPick={(picked) => void add(picked, "post")}
            max={room}
            testId="post-media-source"
          />
          <AttachSourceSheet
            open={source === "files"}
            onClose={() => setSource(null)}
            sources={["files"]}
            onDevice={() => undefined}
            onPick={(picked) => void add(picked, "postfile")}
            max={room}
            testId="post-files-source"
          />
          <span className="flex-1 self-center text-[12px] tabular-nums text-text-tertiary">
            {used > maxText - 200 ? `${used} / ${maxText}` : ""}
          </span>
          <Button onClick={()=>void publish()} disabled={!canPublish} loading={create.isPending} data-testid="composer-publish">
            {publishAt?"Запланировать":t("vibex.composer.publish")}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <Avatar name={`${me.firstName} ${me.lastName}`} userId={me.id} version={me.avatarVersion} size={40} />
        <textarea
          autoFocus
          value={text}
          maxLength={Math.max(0,maxText-foldSize(fold))}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canPublish) void publish();
          }}
          placeholder={poll?"Задать вопрос…":t("vibex.composer.placeholder")}
          style={{minHeight:poll?60:120}} className="min-h-[120px] flex-1 resize-none bg-transparent pt-2 text-[16px] leading-[1.45] outline-none placeholder:text-text-tertiary"
          data-mention="post" data-testid="composer-text"
        />
      </div>
      <FoldEditor value={fold} set={setFold} room={maxText-text.length}/>
      <Mentions field="post" value={text} change={setText}/>
      <div className="pl-12"><Badges value={notices}/></div>
      {noticeOpen&&<ContentNotices initial={notices} close={()=>showNotices(false)} save={value=>{mark(value);showNotices(false)}}/>}
      {article&&<div className="my-3 flex items-center gap-2 rounded-2xl border border-border p-3"><RiArticleLine className="shrink-0 text-primary"/><button onClick={()=>showArticles(true)} className="min-w-0 flex-1 truncate text-left">{article.title}</button><button aria-label="Открепить статью" onClick={()=>attach(null)}>✕</button></div>}
      {poll&&<PollEditor value={poll} set={setPoll}/>}
      {publishAt&&<button className="my-2 text-sm text-primary" onClick={()=>showCalendar(true)}>Публикация · {new Date(publishAt).toLocaleString("ru")}</button>}
      {calendar&&<Schedule initial={publishAt} close={()=>showCalendar(false)} save={v=>{schedule(v);showCalendar(false);if(v&&canPublish)void publish(v)}}/>}
      <AnimatePresence initial={false}>
        {(media.length > 0 || pending.length > 0) && (
          <motion.div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            {media.map((m) => (
              <div key={m.id} className="relative">
                {m.kind === "video" ? <VibexVideoTile file={m} className="aspect-square w-full rounded-2xl" /> : <VibexImage file={m} className="aspect-square w-full rounded-2xl" />}
                <button
                  type="button"
                  className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-[rgba(20,20,30,0.6)] text-white"
                  aria-label={t("common.remove")}
                  onClick={() => {
                    setMedia((x) => x.filter((y) => y.id !== m.id));

                  }}
                >
                  <RiCloseLine className="size-4" />
                </button>
              </div>
            ))}
            {pending.map((p) => (
              <div key={p.key} className="flex aspect-square items-center justify-center rounded-2xl bg-surface-secondary text-text-tertiary">
                <Spinner />
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {docs.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5" data-testid="composer-docs">
          {docs.map((d) => (
            <div key={d.id} className="flex items-center gap-2 rounded-2xl bg-surface-secondary px-3 py-2">
              <RiAttachment2 className="size-4 shrink-0 text-text-tertiary" />
              <span className="min-w-0 flex-1 truncate text-[14px]">{d.filename}</span>
              <button
                type="button"
                className="flex size-7 items-center justify-center rounded-full text-text-tertiary hover:bg-surface-hover"
                aria-label={t("common.remove")}
                onClick={() => {
                  setDocs((x) => x.filter((y) => y.id !== d.id));

                }}
              >
                <RiCloseLine className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </Sheet></>
  );
}

export function FeedEmpty({ mine, reposts }: { mine?: boolean; reposts?: boolean }) {
  const t = useT();
  if (reposts) return <EmptyState icon={<RiRepeat2Line className="size-7" />} title={t("vibex.profile.noReposts")} />;
  return (
    <EmptyState
      icon={<RiImageAddLine className="size-7" />}
      title={mine ? t("vibex.me.noPosts") : t("vibex.feed.empty")}
      hint={mine ? undefined : t("vibex.feed.emptyHint")}
    />
  );
}
