import {PhotoZoom} from "./photo-zoom"
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine, RiDownload2Line, RiFileLine, RiFileTextLine, RiFileZipLine, RiFilmLine, RiFolderOpenLine, RiMusic2Line, RiPlayFill, RiVolumeMuteFill, RiVolumeUpFill } from "@remixicon/react";
import { type VibexFileDto } from "@voidex/shared";
import { cx } from "@/lib/cx";
import { errorMessage } from "@/lib/errors";
import { useLanguage, useT } from "@/lib/i18n";
import { formatBytes } from "@/apps/mail/attachments";
import { Spinner } from "@/ui/controls";
import { toast } from "@/ui/overlays";
import { opensInFiles, openInFiles } from "@/os/share/open-in-files";
import { filesApi, saveFile, useFileUrl, useVibexMe } from "./data";

function FileIcon({ mime, className }: { mime: string; className?: string }) {
  if (mime.startsWith("video/")) return <RiFilmLine className={className} />;
  if (mime.startsWith("audio/")) return <RiMusic2Line className={className} />;
  if (/zip|rar|7z|gzip/.test(mime)) return <RiFileZipLine className={className} />;
  if (/pdf|text|word|document|sheet|presentation|rtf|markdown|csv/.test(mime)) return <RiFileTextLine className={className} />;
  return <RiFileLine className={className} />;
}

export function VibexImage({ file, className, onClick, fit = "cover" }: { file: VibexFileDto; className?: string; onClick?: () => void; fit?: "cover" | "contain" }) {
  const { data: src, isError } = useFileUrl(file.id);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("relative block overflow-hidden bg-surface-secondary", className)}
      aria-label={file.filename}
      data-testid="vibex-image"
    >
      {src ? (
        <img
          src={src}
          alt=""
          className={cx("size-full", fit === "contain" ? "object-contain" : "object-cover")}
          draggable={false}
          onLoad={(e) => noteRatio(file.id, e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-text-tertiary">{isError ? <RiFileLine className="size-6" /> : <Spinner />}</span>
      )}
    </button>
  );
}

/** Download chip for non-image files; .txt / .prsn also open in Files. */
export function FileChip({ file, tone = "default" }: { file: VibexFileDto; tone?: "default" | "mine" }) {
  const t = useT();
  const lang = useLanguage();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast({ title: errorMessage(t, e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="flex w-full min-w-0 max-w-[280px] items-center gap-1">
      <button
        type="button"
        onClick={() => void run(() => saveFile(file))}
        className={cx(
          "pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2 text-left",
          tone === "mine" ? "bg-white/18 text-white" : "bg-surface-secondary",
        )}
        title={t("vibex.media.download")}
        data-testid="vibex-file"
      >
        <span className={cx("flex size-9 shrink-0 items-center justify-center rounded-xl", tone === "mine" ? "bg-white/20" : "bg-surface text-text-secondary")}>
          {busy ? <Spinner size={16} /> : <FileIcon mime={file.mimeType} className="size-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">{file.filename}</span>
          <span className={cx("block text-[12px]", tone === "mine" ? "text-white/75" : "text-text-tertiary")}>{formatBytes(file.size, lang)}</span>
        </span>
        <RiDownload2Line className={cx("size-4 shrink-0", tone === "mine" ? "text-white/80" : "text-text-tertiary")} />
      </button>
      {opensInFiles(file.filename) && (
        <button
          type="button"
          onClick={() => void run(async () => openInFiles(file.filename, await filesApi.blob(file.id)))}
          className={cx("pressable grid size-10 shrink-0 place-items-center rounded-2xl", tone === "mine" ? "bg-white/18 text-white" : "bg-surface-secondary text-text-secondary")}
          aria-label={t("files.openInFiles")}
          title={t("files.openInFiles")}
          data-testid="vibex-file-open-files"
        >
          <RiFolderOpenLine className="size-[18px]" />
        </button>
      )}
    </span>
  );
}

/** A video from Vibex: shown from a blob URL (fetched with the access token). */
export function VibexVideoTile({ file, className, onClick, autoplay }: { file: VibexFileDto; className?: string; onClick?: () => void; autoplay?: boolean }) {
  const { data: src, isError } = useFileUrl(file.id);
  return (
    <button type="button" onClick={onClick} className={cx("relative block overflow-hidden bg-black/80", className)} aria-label={file.filename} data-testid="vibex-video">
      {src ? (
        <video src={src} className="size-full object-cover" muted playsInline loop autoPlay={autoplay} preload="metadata" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-white/70">{isError ? <RiFilmLine className="size-6" /> : <Spinner className="text-white" />}</span>
      )}
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur">
          <RiPlayFill className="size-6" />
        </span>
      </span>
    </button>
  );
}

// ------------------------------------------------------------- shapes (Update 3 · F1)

/**
 * Update 3 · F1 (SR5136): a picture keeps its own shape in the feed: square (1:1), wide
 * (16:9) or tall like a phone screen (9:16). Tall ones are as high as the card allows (520 px) and as
 * wide as that height needs, so a feed of them stays calm. The frame crops a little at most; the file
 * itself is never changed, and the viewer shows it whole.
 *
 * The shape is learned from the file once it loads (the server keeps no sizes) and remembered for the
 * session, so a post never jumps twice.
 */
export type MediaShape = "square" | "wide" | "tall";
const ratios = new Map<string, number>();
const ratioListeners = new Set<() => void>();
export function noteRatio(id: string, r: number) {
  if (!Number.isFinite(r) || r <= 0 || Math.abs((ratios.get(id) ?? 0) - r) < 0.01) return;
  ratios.set(id, r);
  ratioListeners.forEach((f) => f());
}
export function shapeOf(r: number | undefined): MediaShape {
  if (r === undefined) return "square";
  return r >= 1.25 ? "wide" : r <= 0.8 ? "tall" : "square";
}
export function useShape(id: string | undefined): MediaShape {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    ratioListeners.add(f);
    return () => {
      ratioListeners.delete(f);
    };
  }, []);
  return shapeOf(id ? ratios.get(id) : undefined);
}
/** Photo frames retain the existing crop limits. */
const TALL_MAX_H = 520;
// Constrain both dimensions together so the controls stay on the picture, even in short windows.
export function videoFrame(ratio = 1): CSSProperties {
  const aspectRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  if (aspectRatio < 1) return { aspectRatio, width: `min(100%, ${aspectRatio * 55}svh, ${aspectRatio * 480}px)` };
  return { aspectRatio, width: `min(100%, ${aspectRatio * 78}svh, ${aspectRatio * 720}px)`, maxWidth: "100%" };
}
function frameStyle(shape: MediaShape, carousel = false): CSSProperties {
  if (shape === "wide") return { aspectRatio: "16 / 9", width: "100%" };
  // In a carousel every slide shares one frame: a tall one is 4:5 there (the slides stay full width).
  if (shape === "tall") return carousel ? { aspectRatio: "4 / 5", width: "100%", maxHeight: TALL_MAX_H } : { aspectRatio: "9 / 16", width: `min(100%, ${Math.round((TALL_MAX_H * 9) / 16)}px)` };
  return { aspectRatio: "1 / 1", width: "100%" };
}

// ------------------------------------------------------------- videos (Update 3 · F3)

/** F3: only one feed video has sound at a time. */
let soundOwner: HTMLVideoElement | null = null;
function takeSound(v: HTMLVideoElement) {
  if (soundOwner && soundOwner !== v) {
    soundOwner.muted = true;
    soundOwner.dispatchEvent(new Event("vx-muted"));
  }
  soundOwner = v;
}

function formatClock(s: number) {
  if (!Number.isFinite(s) || s <= 0) return "";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/**
 * F3: a video in a post. Its own shape (no stretched frames). With autoplay on it plays muted while most
 * of it is on screen and pauses when it scrolls away; otherwise a clear play button. The sound button
 * turns this one's sound on (any other feed video goes quiet); a tap opens it large with sound.
 * The controls fade in; the remaining time shows in the corner.
 */
export function PostVideo({ file, onOpen, autoplay, style, className }: { file: VibexFileDto; onOpen?: () => void; autoplay: boolean; style?: CSSProperties; className?: string }) {
  const t = useT();
  const { data: src, isError } = useFileUrl(file.id);
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [left, setLeft] = useState("");
  useEffect(() => {
    const el = box.current;
    const v = video.current;
    if (!el || !v || !src) return;
    if (!autoplay) { v.pause(); return; }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        if (e.intersectionRatio >= 0.6) void v.play().catch(() => undefined);
        else v.pause();
      },
      { threshold: [0, 0.6, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [src, autoplay]);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const quiet = () => setMuted(true);
    v.addEventListener("vx-muted", quiet);
    return () => {
      v.removeEventListener("vx-muted", quiet);
      if (soundOwner === v) soundOwner = null;
    };
  }, [src]);
  return (
    <div ref={box} className={cx("group relative overflow-hidden bg-black", className)} style={style} data-testid="vibex-video" data-playing={playing || undefined} data-shape={shapeOf(ratios.get(file.id))}>
      {src ? (
        <video
          ref={video}
          src={src}
          className="size-full object-contain"
          muted={muted}
          playsInline
          loop
          preload="metadata"
          onLoadedMetadata={(e) => {
            noteRatio(file.id, e.currentTarget.videoWidth / Math.max(1, e.currentTarget.videoHeight));
            setLeft(formatClock(e.currentTarget.duration));
          }}
          onTimeUpdate={(e) => setLeft(formatClock(e.currentTarget.duration - e.currentTarget.currentTime))}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          data-testid="vibex-video-el"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-white/70">{isError ? <RiFilmLine className="size-6" /> : <Spinner className="text-white" />}</span>
      )}
      {/* A tap anywhere opens it large (with sound and full controls). */}
      <button type="button" onClick={onOpen} className="absolute inset-0" aria-label={file.filename} data-testid="vibex-video-open" />
      <AnimatePresence>
        {!playing && (
          <motion.span
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.08 }}
            transition={{ duration: 0.18 }}
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur" data-testid="vibex-video-play">
              <RiPlayFill className="ml-0.5 size-8" />
            </span>
          </motion.span>
        )}
      </AnimatePresence>
      {left && <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-[12px] font-medium tabular-nums text-white">{left}</span>}
      {src && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const v = video.current;
            if (!v) return;
            const next = !muted;
            if (!next) takeSound(v);
            v.muted = next;
            setMuted(next);
            if (v.paused) void v.play().catch(() => undefined);
          }}
          aria-label={muted ? t("vibex.media.soundOn") : t("vibex.media.soundOff")}
          aria-pressed={!muted}
          className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-black/50 text-white transition-opacity"
          data-testid="vibex-video-sound"
        >
          {muted ? <RiVolumeMuteFill className="size-[18px]" /> : <RiVolumeUpFill className="size-[18px]" />}
        </button>
      )}
    </div>
  );
}

export function MediaGrid({ media, className, actions }: { media: VibexFileDto[]; className?: string; actions?: React.ReactNode }) {
  const [open, setOpen] = useState<number | null>(null);
  const autoplay = useVibexMe().data?.settings.media.autoplay ?? true;
  const items = media.filter((m) => m.kind === "image" || m.kind === "video");
  const shape = useShape(items[0]?.id);
  if (!items.length) return null;
  const one = items[0]!;
  const frame = one.kind === "video" ? videoFrame(ratios.get(one.id)) : frameStyle(shape);
  return (
    <>
      {items.length === 1 ? (
        <div className={cx("overflow-hidden rounded-2xl", one.kind==="video" && "mx-auto", className)} style={frame} data-testid="vibex-media" data-shape={shape}>
          {one.kind === "video" ? (
            <PostVideo file={one} onOpen={() => setOpen(0)} className="size-full" autoplay={autoplay} />
          ) : (
            <VibexImage file={one} onClick={() => setOpen(0)} className="size-full" />
          )}
        </div>
      ) : (
        <MediaCarousel items={items} onOpen={setOpen} autoplay={autoplay && open===null} className={className} />
      )}
      <Lightbox files={items} index={open} onIndex={setOpen} actions={actions} />
    </>
  );
}

function MediaCarousel({items,onOpen,autoplay,className}:{items:VibexFileDto[],onOpen:(i:number)=>void,autoplay:boolean,className?:string}){
 const strip=useRef<HTMLDivElement>(null)
 const drag=useRef({start:0,x:0,moved:false})
 const t=useT()
 const move=(direction:number)=>strip.current?.scrollBy({left:direction*strip.current.clientWidth*.78,behavior:"smooth"})
 return <div className={cx("post-reel",className)} data-gesture-owner="album" data-testid="vibex-media">
  <div ref={strip} className="reel-strip" tabIndex={0} aria-label="Медиа публикации"
   onKeyDown={e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();move(e.key==="ArrowLeft"?-1:1)}}}
   onPointerDown={e=>{drag.current={start:e.currentTarget.scrollLeft,x:e.clientX,moved:false}}}
   onPointerMove={e=>{
    if(e.pointerType!=="mouse"||e.buttons!==1)return
    const d=drag.current,dx=e.clientX-d.x
    if(Math.abs(dx)>5||d.moved){e.currentTarget.setPointerCapture(e.pointerId);d.moved=true;e.currentTarget.scrollLeft=d.start-dx}
   }}
   onClickCapture={e=>{if(drag.current.moved&&e.detail){e.preventDefault();e.stopPropagation()}}}>
   {items.map((file,i)=><div key={file.id} style={{aspectRatio:Math.max(.44,Math.min(1.5,ratios.get(file.id)??.68))}}>
    {file.kind==="video"?<PostVideo file={file} autoplay={autoplay} className="size-full" onOpen={()=>onOpen(i)}/>:<VibexImage file={file} className="size-full" onClick={()=>onOpen(i)}/>}
   </div>)}
  </div>
  <button aria-label={t("vibex.media.previous")} onClick={()=>move(-1)}><RiArrowLeftSLine/></button>
  <button aria-label={t("vibex.media.next")} onClick={()=>move(1)}><RiArrowRightSLine/></button>
 </div>
}

function Neighbor({file,side}:{file:VibexFileDto,side:number}){
 const {data:src}=useFileUrl(file.id)
 if(!src)return null
 const style={left:(side*101)+"%"}
 return file.kind==="video"?<video className="viewer-neighbor" muted playsInline preload="metadata" src={src} style={style}/>:<img alt="" className="viewer-neighbor" src={src} style={style}/>
}

/** Step 2.9: a post's Files attachments (download / open in Files), under its media. */
export function PostFiles({ media, className }: { media: VibexFileDto[]; className?: string }) {
  const files = media.filter((m) => m.kind === "file" || m.kind === "audio");
  if (!files.length) return null;
  return (
    <div className={cx("flex flex-col gap-1.5", className)} data-testid="post-files">
      {files.map((f) => (
        <FileChip key={f.id} file={f} />
      ))}
    </div>
  );
}

/**
 * The media viewer: pictures and videos of one post or of a profile gallery.
 *   phone  swipe left / right between items, tap outside to close
 *   PC     arrow buttons and keyboard ← →, Esc closes
 * No author caption over the picture — the context (post, profile) is known.
 */
export function Lightbox({ files, index, onIndex, actions }: { actions?:React.ReactNode; files: VibexFileDto[]; index: number | null; onIndex: (i: number | null) => void }) {
  const t = useT();
  const file = index === null ? null : files[index];
  const { data: src } = useFileUrl(file?.id ?? null);
  const autoplay = useVibexMe().data?.settings.media.autoplay ?? true;
  const go = (d: number) => index !== null && onIndex(Math.max(0, Math.min(files.length - 1, index + d)));

  useEffect(() => {
    if (index === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "Escape") onIndex(null);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  return createPortal(
    <AnimatePresence>
      {file && (
        <motion.div
          className="fixed inset-0 z-[260] flex items-center justify-center bg-[rgba(10,10,18,0.9)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={e=>{e.stopPropagation();onIndex(null)}}
          role="dialog"
          aria-modal="true"
          aria-label={t("vibex.media.viewer")}
          onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}
          onContextMenu={e=>{e.preventDefault();e.stopPropagation()}} onDoubleClick={e=>e.stopPropagation()}
          data-testid="vibex-lightbox" data-gesture-owner="viewer" data-zoomable={file.kind==="image"||undefined} data-album={!!actions||undefined}
          data-index={index}
        >
          {actions&&file.kind==="image"&&src&&<img className="viewer-haze" alt="" src={src}/>}
          <motion.div
            key={file.id}
            className="flex max-h-[88dvh] max-w-[94vw] touch-pan-y items-center justify-center"
            initial={{ scale: 0.995, opacity: .85 }}
            animate={{ scale: 1, opacity: 1 }}
            drag={files.length > 1 && file.kind!=="image" ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={.95}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 || info.velocity.x < -500) go(1);
              else if (info.offset.x > 80 || info.velocity.x > 500) go(-1);
            }}
            onClick={(e) => e.stopPropagation()}
            data-testid="vibex-lightbox-item"
          >
            {actions&&[-1,1].map(side=>files[index!+side]&&<Neighbor key={side} side={side} file={files[index!+side]!}/>)}
            {!src ? (
              <Spinner className="text-white" />
            ) : file.kind === "video" ? (
              <video src={src} className="max-h-[88dvh] max-w-[94vw] rounded-xl shadow-window" controls playsInline autoPlay={autoplay} data-testid="vibex-lightbox-video" />
            ) : (
              <PhotoZoom close={()=>onIndex(null)} key={file.id} src={src} go={go}/>
            )}
          </motion.div>
          <div className="absolute right-3 top-[max(var(--safe-top),12px)] flex gap-2">
            <button
              className="pressable flex size-10 items-center justify-center rounded-full bg-white/12 text-white"
              aria-label={t("vibex.media.download")}
              onClick={(e) => {
                e.stopPropagation();
                void saveFile(file);
              }}
            >
              <RiDownload2Line className="size-5" />
            </button>
            <button className="pressable flex size-10 items-center justify-center rounded-full bg-white/12 text-white" aria-label={t("common.close")} onClick={() => onIndex(null)} data-testid="vibex-lightbox-close">
              <RiCloseLine className="size-6" />
            </button>
          </div>
          {actions&&<div className="album-actions" onClick={e=>{
            e.stopPropagation()
            if((e.target as Element).closest('[data-testid=post-share],[data-testid=post-comment]'))onIndex(null)
          }}>{actions}</div>}
          {(files.length > 1 || actions) && (
            <>
              <span className="viewer-count absolute bottom-[max(var(--safe-bottom),16px)] rounded-full bg-white/12 px-3 py-1 text-[13px] text-white/85">
                {index! + 1} / {files.length}
              </span>
              <button
                className="pressable absolute left-3 disabled:invisible hidden size-11 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-30 sm:flex"
                aria-label={t("vibex.media.previous")}
                disabled={index === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  go(-1);
                }}
                data-testid="vibex-lightbox-prev"
              >
                <RiArrowLeftSLine className="size-7" />
              </button>
              <button
                className="pressable absolute right-3 disabled:invisible hidden size-11 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-30 sm:flex"
                aria-label={t("vibex.media.next")}
                disabled={index === files.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  go(1);
                }}
                data-testid="vibex-lightbox-next"
              >
                <RiArrowRightSLine className="size-7" />
              </button>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
