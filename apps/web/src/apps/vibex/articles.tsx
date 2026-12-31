import {Trash} from "./jelly"
import {queryClient} from "@/lib/query"
import { BlockTools, Crop, TablePicker, GridTable, CodeEditor, Code } from "./article-tools"
import { useEffect, useRef, useState, useMemo } from "react"
import { createPortal } from "react-dom"
import DOMPurify from "dompurify"
import {
  RiArrowGoBackLine, RiArrowGoForwardLine, RiEyeLine,
  RiArrowLeftSLine, RiArrowRightSLine,
  RiArticleLine,
  RiImageAddLine,
  RiEditLine,

  RiAddLine,
  RiCloseLine,
  RiDoubleQuotesL,
  RiListUnordered,
  RiListOrdered,
  RiLink,
} from "@remixicon/react"
import type {
  ArticleDraft as Draft,
  ArticleBlock as Block,
  VibexPostDto as Post,
  VibexFileDto as FileDto,
} from "@voidex/shared"
import { api, ApiError } from "@/lib/api"
import { Sheet, toast, useVisualViewport } from "@/ui/overlays"
import { useFileUrl, usePost, filesApi, useCreatePost } from "./data"
import { useVibexSelf } from "./vibex-session"
import { Lightbox, VibexImage } from "./media"
import "./articles.css"

const path = "/api/vibex/articles"
const uid = () => crypto.randomUUID()
const block = (kind: Block["kind"] = "html", text = ""): Block => ({ kind, id: uid(), text })
const blank = (): Draft => ({ id: uid(), revision: 0, title: "", blocks: [block()] })
const clean = (s: string) =>
  DOMPurify.sanitize(s, {
    ALLOWED_TAGS: [
      "div",
      "p",
      "br",
      "h2",
      "h3",
      "b",
      "strong",
      "em",
      "i",
      "s",
      "strike",
      "u",
      "blockquote",
      "ol",
      "ul",
      "li",
      "a",
      "table",
      "tbody",
      "td",
      "tr",
      "th",
      "code",
    ],
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
  })
function excerpt(a: Draft) {
  const doc = document.createElement("div")
  doc.innerHTML = clean(
    a.blocks
      .filter((b) => b.kind === "html")
      .map((b) => b.text)
      .join(" ")
      .replace(/<\/(p|div|h2|h3|li)>/gi, " $&"),
  )
  return [doc.textContent?.trim(),...a.blocks.filter(b=>b.kind==="quote"||b.kind==="pull").map(b=>b.text)].filter(Boolean).join(" ")
}
const ready = (a: Draft) =>
  !!a.title.trim() && a.blocks.every(b=>b.kind!=="fold" || (b.heading?.trim() && b.text.trim())) &&
  (!!excerpt(a) ||
    a.blocks.some((b) => b.cells?.some((row) => row.some((v) => v.trim()))) ||
    a.blocks.some((b) => b.kind === "media" || (b.kind !== "html" && b.text.trim())))
const warn = (title: string) => toast({ title, tone: "danger" })


function Surface({ back, children }: { back: () => void; children: React.ReactNode }) {
  const vv = useVisualViewport(true)
  useEffect(()=>{
    let frame=0,timer=0
    function reveal(){
      const el=document.activeElement as HTMLElement|null
      const pane=el?.closest<HTMLElement>(".article-scroll")
      if(!el||!pane||!el.matches("input,textarea,[contenteditable=true]"))return
      const sel=window.getSelection()
      let box=el.getBoundingClientRect()
      if(el.isContentEditable&&sel?.focusNode&&el.contains(sel.focusNode)){
        const range=document.createRange()
        range.setStart(sel.focusNode,sel.focusOffset);range.collapse(true)
        const rect=range.getClientRects()[0]
        if(rect?.height)box=rect
      }
      const bounds=pane.getBoundingClientRect()
      const viewport=window.visualViewport
      const bottom=Math.min(bounds.bottom,viewport?viewport.height+viewport.offsetTop:innerHeight)-28
      const top=Math.max(bounds.top,viewport?.offsetTop||0)+18
      if(box.bottom>bottom)pane.scrollTop+=box.bottom-bottom
      else if(box.top<top)pane.scrollTop-=top-box.top
    }
    function schedule(){
      cancelAnimationFrame(frame);clearTimeout(timer)
      frame=requestAnimationFrame(reveal);timer=window.setTimeout(reveal,300)
    }
    const events=["selectionchange","focusin","input","pointerup"]
    events.forEach(k=>document.addEventListener(k,schedule))
    schedule()
    return ()=>{events.forEach(k=>document.removeEventListener(k,schedule));cancelAnimationFrame(frame);clearTimeout(timer)}
  },[vv?.height,vv?.top])
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key !== "Escape") return
      const dialog = document.querySelector<HTMLElement>(".art-crop, .art-shade")
      if (dialog) {
        ;(dialog.querySelector<HTMLElement>('[aria-label="Отмена"],[aria-label="Закрыть"]') || dialog).click()
        e.stopImmediatePropagation()
        return
      }
      e.stopImmediatePropagation()
      if (!document.querySelector('[data-testid="vibex-lightbox"]')) back()
    }
    window.addEventListener("keydown", esc, true)
    return () => window.removeEventListener("keydown", esc, true)
  }, [back])
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="article-surface bg-surface text-text"
      data-gesture-owner="article"
      style={
        {
          height: vv?.height,
          top: vv?.top,
          "--art-height": vv ? vv.height + "px" : undefined,
          "--art-top": vv ? vv.top + "px" : undefined,
        } as React.CSSProperties
      }
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  )
}
function Back({ go }: { go: () => void }) {
  return (
    <button aria-label="Назад" onClick={go}>
      <RiArrowLeftSLine size={28} />
    </button>
  )
}

export function ArticleCard({ post }: { post: Post }) {
  const a = post.article!
  const cover = useFileUrl(a.cover?.id ?? null).data
  const [opened, open] = useState(false)
  const snippet = useMemo(() => excerpt(a).slice(0, 280), [a])
  return (
    <div className="mx-3 mb-3" onClick={(e) => e.stopPropagation()}>
      <button className="article-card" data-testid="article-card" onClick={() => open(true)}>
        {cover && <img src={cover} alt="" />}
        <span className="relative flex items-center gap-1 text-xs text-white/80">
          <RiArticleLine size={15} />
          Статья
        </span>
        <strong className="relative my-1 line-clamp-3 text-xl leading-tight">{a.title}</strong>
        <span className="relative line-clamp-2 text-sm leading-snug text-white/75">{snippet}</span>
      </button>
      {opened && <Reader article={a} author={post.author.name} back={() => open(false)} />}
    </div>
  )
}

function Gallery({ files }: { files: FileDto[] }) {
  const [index, view] = useState<number | null>(null)
  if (files.length > 4)
    return (
      <div className="grid gap-3">
        {Array.from({ length: Math.ceil(files.length / 4) }, (_, i) => (
          <Gallery key={i} files={files.slice(i * 4, i * 4 + 4)} />
        ))}
      </div>
    )
  return (
    <div className="article-gallery" data-count={files.length}>
      {files.map((file, i) =>
        file.kind === "video" ? (
          <Clip key={file.id} file={file} open={() => view(i)} />
        ) : (
          <VibexImage key={file.id} file={file} onClick={() => view(i)} className="size-full" />
        ),
      )}
      <Lightbox files={files} index={index} onIndex={view} />
    </div>
  )
}
function Clip({ file, open }: { file: FileDto; open: () => void }) {
  const src = useFileUrl(file.id).data
  return (
    <button className="relative" onClick={open}>
      <video src={src} muted playsInline className="size-full object-cover" />
      <span className="absolute inset-0 grid place-items-center bg-black/20 text-white">▶</span>
    </button>
  )
}
function Embedded({ id }: { id: string }) {
  const { data: p, isLoading } = usePost(id)
  return (
    <div className="rounded-xl border border-border p-3">
      {p ? (
        <>
          <b>{p.author.name}</b>
          <p>{p.text || p.article?.title}</p>
          {!!p.media.length && <Gallery files={p.media.filter((f) => ["video", "image"].includes(f.kind))} />}
        </>
      ) : isLoading ? (
        "Загрузка…"
      ) : (
        "Публикация недоступна"
      )}
    </div>
  )
}
function Quote({b,edit}:{b:Block;edit?:(v:Partial<Block>)=>void}){
 const [collapsed,fold]=useState(false)
 const pull=b.kind==="pull"
 const accent=b.accent||"#3985fa"
 return <div className={"article-quote"+(pull?" pull":"")} style={{"--quote":accent} as React.CSSProperties}>
  {pull?<><span aria-hidden>“</span><span aria-hidden>”</span></>:<button type="button" className="quote-shrink" aria-label={collapsed?"Развернуть цитату":"Свернуть цитату"} onClick={()=>fold(!collapsed)}>{collapsed?"↗":"↘↖"}</button>}
  {edit&&!collapsed?<><textarea placeholder="Текст цитаты" aria-label="Текст цитаты" rows={Math.max(2,b.text.split("\n").length)} value={b.text} onChange={e=>edit({text:e.target.value})}/>
   <input placeholder="Автор" aria-label="Автор цитаты" maxLength={140} value={b.author||""} onChange={e=>edit({author:e.target.value})}/></>:
   <><div className={collapsed?"truncate":"whitespace-pre-wrap"}>{b.text}</div>{b.author&&!collapsed&&<cite>{b.author}</cite>}</>}
 </div>
}
function FoldEditor({b, change}: {b:Block;change:(patch: Partial<Block>)=>void}) {
  const [expanded,setExpanded] = useState(true)
  return <div className="article-fold">
    <div className="article-fold-head">
      <button type="button" aria-expanded={expanded} aria-label={expanded?"Свернуть блок":"Развернуть блок"}
              aria-controls={"fold-"+b.id} onClick={()=>setExpanded(!expanded)}>
        <RiArrowRightSLine size={22}/>
      </button>
      <input className="font-semibold" aria-label="Заголовок блока" maxLength={140} placeholder="Заголовок блока"
             value={b.heading ?? ""} onChange={e=>change({heading:e.target.value})}/>
    </div>
    <div hidden={!expanded} id={"fold-"+b.id}>
      <textarea aria-label="Текст блока" placeholder="Скрытый текст" value={b.text} onChange={e=>change({text:e.target.value})}/>
    </div>
  </div>
}

function Piece({ b }: { b: Block }) {
  switch (b.kind) {
    case "fold": return <details className="article-fold">
      <summary>{b.heading}</summary>
      <div className="mt-2 whitespace-pre-wrap">{b.text}</div>
    </details>
    case "quote": case "pull": return <Quote b={b}/>
    case "media":
      return (
        <figure>
          <Gallery files={b.files || []} />
          {b.text && (
            <figcaption className="text-sm text-center opacity-70 mt-2 whitespace-pre-wrap">
              {b.text}
            </figcaption>
          )}
        </figure>
      )
    case "line":
      return <hr className="my-6 border-border" />
    case "code":
      return <Code text={b.text} language={b.language} />
    case "table":
      return <GridTable cells={b.cells!} />
    case "math":
      return <p>{b.text}</p>
    case "post":
      return <Embedded id={b.text} />
    case "link":
      return /^https?:\/\//i.test(b.text) ? (
        <a
          className="block rounded-xl border border-border p-3"
          href={b.text}
          target="_blank"
          rel="noopener noreferrer"
        >
          {b.text}
        </a>
      ) : null
    default:
      return <div dangerouslySetInnerHTML={{ __html: clean(b.text) }} />
  }
}
const themes = [
  {},
  { background: "#fff", color: "#19191d" },
  { background: "#f6efdd", color: "#3f3327" },
  { background: "#171b28", color: "#e3e7f1" },
  { background: "#000", color: "#efefef" },
]
const fonts = ["inherit", "Georgia, serif", "system-ui, sans-serif", "monospace"]
function Reader({
  article: a,
  author,
  back,
  action,
}: {
  article: Draft
  author: string
  back: () => void
  action?: React.ReactNode
}) {
  const [prefs, change] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("match:reader") || "null") || [100, 0, 0]
    } catch {
      return [100, 0, 0]
    }
  })
  const [options, toggle] = useState(false)
  const update = (v: number[]) => {
    change(v)
    try {
      localStorage.setItem("match:reader", JSON.stringify(v))
    } catch {}
  }
  const [size, font, theme] = prefs
  return (
    <Surface back={() => (options ? toggle(false) : back())}>
      <div className="flex min-h-0 flex-1 flex-col" style={themes[theme]}>
        <header className="article-bar">
          <Back go={back} />
          <b>{action ? "Предпросмотр" : "Статья"}</b>
          <button onClick={() => toggle(true)} aria-label="Настройки текста">
            Аа
          </button>
          {action}
        </header>
        <div className="article-scroll" data-testid="article-reader">
          <div className="mx-auto max-w-[740px]">
            {a.cover && (
              <div className="art-banner">
                <Gallery files={[a.cover]} />
              </div>
            )}
            <article
              className="article-body px-5 pb-20"
              data-selectable
              style={{ fontSize: (17 * size) / 100, fontFamily: fonts[font] }}
            >
              <div className="mb-5 mt-4 text-sm font-semibold">{author}</div>
              <h1>{a.title}</h1>
              {a.blocks.map((b) => (
                <div key={b.id} className="my-4">
                  <Piece b={b} />
                </div>
              ))}
            </article>
          </div>
        </div>
      </div>
      {options && (
        <Sheet top handleOnly open title="Настройки текста" onClose={() => toggle(false)}>
          <label>
            Размер шрифта · {size}%
            <input
              aria-label="Размер шрифта"
              className="my-4 w-full accent-primary"
              type="range"
              min="75"
              max="165"
              step="5"
              value={size}
              onChange={(e) => update([+e.target.value, font, theme])}
            />
          </label>
          <div className="flex gap-2">
            {fonts.map((f, i) => (
              <button
                key={f}
                aria-label={["По умолчанию", "С засечками", "Без засечек", "Моноширинный"][i]}
                className="flex-1 rounded-xl border py-3 text-xl"
                style={{ fontFamily: f, borderColor: i === font ? "currentColor" : "transparent" }}
                onClick={() => update([size, i, theme])}
              >
                Aa
              </button>
            ))}
          </div>
          <div className="my-5 flex gap-2">
            {themes.map((t, i) => (
              <button
                key={i}
                className="flex-1 rounded-xl border py-3"
                style={{ ...t, boxShadow: theme === i ? "0 0 0 2px #9785ef" : "" }}
                onClick={() => update([size, font, i])}
              >
                {i ? "Aa" : "Авто"}
              </button>
            ))}
          </div>
          <button className="w-1/2" onClick={() => update([100, 0, 0])}>
            Сбросить
          </button>
          <button className="article-cta w-1/2" onClick={() => toggle(false)}>
            Готово
          </button>
        </Sheet>
      )}
    </Surface>
  )
}
type Library = { drafts: Draft[]; published: Post[] }
type SelectionProps = {
  fromPost: boolean
  close: () => void
  attach: (a: Draft) => void
  sync: (drafts: Draft[]) => void
}
export function ArticleLibrary(props: SelectionProps) {
  const [list, set] = useState<Library>(),
    [error, failed] = useState(false),
    [published, tab] = useState(false)
  const [editingPost,target]=useState<string>()
  const [draft, edit] = useState<Draft>(),
    [post, read] = useState<Post>()
  function refresh() {
    failed(false)
    api
      .get<Library>(path)
      .then((data) => {
        set(data)
        props.sync(data.drafts.filter(ready))
      })
      .catch(() => failed(true))
  }
  useEffect(refresh, [])
  if (draft)
    return (
      <Editor
        {...props}
        editingPost={editingPost} initial={draft}
        back={(d) => {
          target(undefined)
          if (list&&!editingPost) props.sync([...list.drafts.filter((a) => a.id !== d.id), d].filter(ready))
          edit(undefined)
          refresh()
        }}
      />
    )
  if (post) return <Reader article={post.article!} author={post.author.name} back={() => read(undefined)} />
  return (
    <Surface back={props.close}>
      <header className="article-bar">
        <Back go={props.close} />
        <b>Статьи</b>
        <button aria-label="Создать статью" onClick={() => edit(blank())}>
          <RiEditLine />
        </button>
      </header>
      <div className="article-scroll">
        <div className="mx-auto max-w-[700px] px-4">
          {!props.fromPost && (
            <div className="my-4 flex rounded-full bg-surface-secondary p-1">
              {["Черновики", "Опубликованные"].map((name, i) => (
                <button
                  key={name}
                  className={
                    "flex-1 rounded-full py-2 text-sm " +
                    (published === !!i ? "bg-surface font-semibold shadow-sm" : "text-text-secondary")
                  }
                  onClick={() => tab(!!i)}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {error ? (
            <button onClick={refresh}>Не удалось загрузить. Повторить</button>
          ) : !list ? (
            "Загрузка…"
          ) : published ? (
            list.published.length ? (
              list.published.map((p) => (
                <div key={p.id} className="flex items-center gap-2 border-b border-border">
                <button className="flex-1 py-4 text-left font-semibold"
                  onClick={() => read(p)}
                >
                  {p.article?.title}
                </button>
                <button className="p-3 text-primary" aria-label="Редактировать статью" onClick={()=>{target(p.id);edit(p.article!)}}><RiEditLine size={20}/></button></div>
              ))
            ) : (
              <p className="my-12 text-center text-text-secondary">Пока нет опубликованных статей</p>
            )
          ) : list.drafts.length ? (
            list.drafts.map((a) => (
              <div key={a.id} className="flex items-center gap-3 border-b border-border py-4">
                <button className="min-w-0 flex-1 text-left" onClick={() => edit(a)}>
                  <div className="text-xs text-text-secondary">
                    Черновик · {new Date(a.updatedAt!).toLocaleString("ru")}
                  </div>
                  <div className="truncate font-semibold">{a.title || "Без названия"}</div>
                  <div className="line-clamp-2 break-words text-sm text-text-secondary">{excerpt(a)}</div>
                </button>
                {props.fromPost && ready(a) && (
                  <button className="text-sm font-semibold text-primary" onClick={() => props.attach(a)}>
                    Добавить
                  </button>
                )}
                <button
                  aria-label="Удалить черновик"
                  className="p-2 text-text-secondary"
                  onClick={async () => {
                    if (confirm("Удалить черновик?"))
                      try {
                        await api.delete(path + "/" + a.id)
                        refresh()
                      } catch {
                        warn("Не удалось удалить")
                      }
                  }}
                >
                  <Trash size={18} />
                </button>
              </div>
            ))
          ) : (
            <p className="my-12 text-center text-text-secondary">Черновиков пока нет</p>
          )}
          <button className="article-cta mx-auto my-6 flex items-center gap-2" onClick={() => edit(blank())}>
            <RiAddLine size={18} />
            Новая статья
          </button>
        </div>
      </div>
    </Surface>
  )
}

function TextArea({
  b,
  focus,
  change,
}: {
  b: Block
  focus: (el: HTMLDivElement) => void
  change: (value: string) => void
}) {
  const [initial] = useState(() => clean(b.text))
  return (
    <div
      role="textbox"
      aria-label="Текст статьи"
      data-placeholder="Начните писать…"
      className="article-edit"
      contentEditable
      suppressContentEditableWarning
      dangerouslySetInnerHTML={{ __html: initial }}
      onFocus={(e) => focus(e.currentTarget)}
      onPaste={(e) => {
        e.preventDefault()
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"))
      }}
      onDrop={(e) => e.preventDefault()}
      onInput={(e) => change(e.currentTarget.innerHTML)}
    />
  )
}
// Existing drafts may contain a standalone rich-text table.
function upgrade(draft: Draft) {
  const blocks = draft.blocks.flatMap<Block>((b) => {
    if (b.kind === "media" && b.files && b.files.length > 4) {
      const groups: Block[] = []
      for (let i = 0; i < b.files.length; i += 4)
        groups.push({ ...b, id: i ? uid() : b.id, files: b.files.slice(i, i + 4) })
      return groups
    }
    if (b.kind === "html" && /^<table[ >]/i.test(b.text)) {
      const doc = document.createElement("div")
      doc.innerHTML = clean(b.text)
      const t = doc.firstChild
      if (t instanceof HTMLTableElement && doc.childNodes.length === 1) {
        const cells = Array.from(t.rows, (r) => Array.from(r.cells, (c) => c.textContent || ""))
        if (
          cells.length &&
          cells.length <= 10 &&
          cells[0].length &&
          cells[0].length <= 10 &&
          cells.every((r) => r.length === cells[0].length)
        )
          return [{ ...b, kind: "table" as const, text: "", cells }]
      }
    }
    return [b]
  })
  return { ...draft, blocks }
}
import {useVibexMe} from "./data"
function Editor({
  editingPost,initial,
  fromPost,
  attach,
  back,
  close,
}: SelectionProps & { editingPost?:string;initial: Draft; back: (draft: Draft) => void }) {
  const me = useVibexSelf()!
  const create = useCreatePost()
  const [history, setHistory] = useState(() => ({
    drafts: [upgrade(initial)], index: 0, restore: 0
  }))
  const a = history.drafts[history.index]!
  function update(value: Draft | ((previous: Draft) => Draft)) {
    setHistory(h => {
      const before = h.drafts[h.index]!
      const after = typeof value === "function" ? value(before) : value
      if (after === before) return h
      const drafts = h.drafts.slice(Math.max(0,h.index-99), h.index+1)
      drafts.push(after)
      return { ...h, drafts, index: drafts.length-1 }
    })
  }
  function step(delta: number) {
    const index = history.index + delta
    const draft = history.drafts[index]
    if (!draft || busy) return
    field.current = null
    if (!draft.blocks.some(b => b.id === anchor.current)) anchor.current = draft.blocks[0]!.id
    open("")
    setHistory({...history, index, restore: history.restore+1})
  }
  const
    [preview, show] = useState(false),
    [busy, lock] = useState(false)
  const [status, note] = useState(initial.revision ? "Сохранено" : "Черновик")
  const [menu, open] = useState(""),
    [value, write] = useState(""),
    [cropFile, setCrop] = useState<File>()
  const cover = useRef<HTMLInputElement>(null),
    upload = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLDivElement | null>(null),
    anchor = useRef(initial.blocks[0]!.id)
  const seq = useRef(initial.revision),
    saved = useRef(a),
    chain = useRef(Promise.resolve())
  const limit=useVibexMe().data?.person.premium?6000:3000
  const count=a.title.length+a.blocks.reduce((n,b)=>n+(b.heading?.length||0)+(b.author?.length||0)+(b.kind==="table"?b.cells!.flat().join(""):b.kind==="html"?b.text.replace(/<[^>]*>/g,"").replace(/&(?:\w+|#\d+);/g," "):b.kind==="post"?"":b.text).length,0)
  const queued = useRef(a)
  function save(d: Draft) {
    if(count>limit){note("Превышен лимит");return Promise.resolve()}
    queued.current = d
    const job = chain.current.then(async () => {
      if (saved.current === d) return
      note("Сохраняем…")
      const payload = {...d, revision:seq.current}
      const post = () => api.post<Draft>(path, payload)
      const result = await post().catch(async error => {
        if (!(error instanceof ApiError) || (error.status !== 0 && error.status < 500)) throw error
        await new Promise(resolve => setTimeout(resolve, 800))
        return post()
      }).catch(async error => {
        // A lost response can leave a successfully written draft one revision ahead.
        if (!(error instanceof ApiError) || error.status !== 409) throw error
        const stored = (await api.get<Library>(path)).drafts.find(item=>item.id===d.id)
        if (stored?.revision !== payload.revision+1 || stored.title !== d.title ||
            stored.cover?.id !== d.cover?.id || JSON.stringify(stored.blocks) !== JSON.stringify(d.blocks)) throw error
        return stored
      })
      seq.current = result.revision
      saved.current = d
      note("Сохранено")
    })
    chain.current = job.catch(() => note("Ошибка сохранения"))
    return job
  }
  useEffect(() => {
    if (editingPost){note(history.index?"Изменено":"Опубликовано");return}
    if (a === queued.current) return
    note("Изменено")
    const timer = setTimeout(() => void save(a), 700)
    function flush() {
      if (document.hidden) void save(a)
    }
    document.addEventListener("visibilitychange", flush)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", flush)
    }
  }, [a])
  async function finish(mode: "back" | "publish" | "attach") {
    if(editingPost&&mode==="back"){
      if(history.index&&!confirm("Выйти без сохранения изменений?"))return
      return back(initial)
    }
    if(count>limit){warn("Сократите статью на "+(count-limit)+" знаков");return}
    if (busy) return
    lock(true)
    try {
      if(editingPost){
        const updated=await api.post<Draft>(path+"/"+editingPost,{...a,revision:initial.revision})
        void queryClient.invalidateQueries({queryKey:["vibex"]})
        toast({title:"Статья обновлена"})
        return back(updated)
      }
      await save(a)
      if (mode === "back") return back({ ...a, revision: seq.current })
      if (mode === "attach") return attach({ ...a, revision: seq.current })
      await create.mutateAsync({ text: "", mediaIds: [], articleId: a.id, articleRevision: seq.current })
      toast({ title: "Статья опубликована" })
      close()
    } catch {
      warn("Не удалось сохранить изменения. Проверьте подключение или версию черновика.")
    } finally {
      lock(false)
    }
  }
  function change(id: string, changes: Partial<Block>) {
    update(prev => {
      const current = prev.blocks.find(b=>b.id===id)
      if (!current || (Object.keys(changes) as (keyof Block)[]).every(k=>current[k]===changes[k])) return prev
      return {...prev, blocks:prev.blocks.map(b=>b===current ? {...b,...changes} : b)}
    })
  }
  function removeBlock(i: number) {
    const blocks = a.blocks.slice()
    blocks.splice(i, 1)
    if (blocks[i]?.kind === "html" && !blocks[i].text && blocks[i - 1]?.kind === "html") blocks.splice(i, 1)
    if (!blocks.some((b) => b.kind === "html")) blocks.push(block())
    if (!blocks.some((b) => b.id === anchor.current))
      anchor.current = blocks[Math.max(0, i - 1)]?.id ?? blocks[0].id
    update({ ...a, blocks })
  }
  function move(i: number, step: number) {
    const blocks = a.blocks.slice()
    let j = i + step
    while (blocks[j]?.kind === "html" && !blocks[j].text.trim()) j += step
    if (!blocks[j]) return
    const [moved] = blocks.splice(i, 1)
    blocks.splice(j, 0, moved)
    update({ ...a, blocks })
    requestAnimationFrame(() =>
      document.getElementById("piece-" + moved.id)?.scrollIntoView({ block: "nearest" }),
    )
  }
  function insert(b: Block, ...others: Block[]) {
    const next = block(),
      id = anchor.current
    update((prev) => {
      const blocks = [...prev.blocks]
      const index = blocks.findIndex((o) => o.id === id)
      blocks.splice(index < 0 ? blocks.length : index + 1, 0, b, ...others, next)
      return { ...prev, blocks }
    })
    anchor.current = next.id
    field.current = null
    open("")
    requestAnimationFrame(() => document.getElementById("piece-" + b.id)?.scrollIntoView({ block: "center" }))
  }
  async function add(files: FileList | null) {
    if (!files?.length || busy) return
    const selected = Array.from(files)
    if (a.blocks.length + Math.ceil(selected.length / 4) + 1 > 150)
      return warn("В статье может быть до 150 блоков")
    lock(true)
    try {
      const groups: Block[] = []
      for (const file of selected) {
        if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime))$/.test(file.type)) throw Error()
        if (!groups.length || groups.at(-1)!.files!.length === 4)
          groups.push({ ...block("media"), files: [] })
        groups.at(-1)!.files!.push(await filesApi.upload(file, "post"))
      }
      insert(groups[0], ...groups.slice(1))
    } catch {
      warn("Не удалось загрузить медиафайл")
    } finally {
      lock(false)
    }
  }
  function format(command: string, arg = "") {
    const el = field.current?.isConnected
      ? field.current
      : document.getElementById("piece-" + anchor.current)?.querySelector<HTMLDivElement>(".article-edit") ||
        document.querySelector<HTMLDivElement>(".article-edit")
    if (!el) return
    el.focus()
    document.execCommand(command, false, arg)
    change(el.parentElement!.id.slice(6), { text: el.innerHTML })
  }
  const submit = (
    <button
      disabled={busy || !ready(a)}
      className="article-cta"
      onClick={() => finish(fromPost ? "attach" : "publish")}
    >
      {editingPost?"Сохранить":fromPost ? "Добавить" : "Опубликовать"}
    </button>
  )
  if (preview) return <Reader article={a} author={me.firstName} back={() => show(false)} action={submit} />
  function toggle(k: string) {
    open(menu === k ? "" : k)
    write("")
  }
  function addSpecial() {
    const text = value.trim()
    if (!text) return
    if (menu === "Предпросмотр ссылки" && !/^https?:\/\/[^\s]+$/i.test(text))
      return warn("Введите ссылку с https://")
    if (menu === "Публикация") {
      const id = text
        .split(/[/?=#]/)
        .filter(Boolean)
        .pop()!
      if (!/^[a-z0-9-]{1,64}$/i.test(id)) return warn("Проверьте ссылку на пост")
      insert(block("post", id))
      return
    }
    insert(block("link", text))
  }
  return (
    <Surface back={() => (menu ? open("") : finish("back"))}>
      <header className="article-bar article-editor-bar">
        <Back go={() => finish("back")} />
        <small className="mr-auto truncate text-text-secondary"><span className={count>limit?"text-red-500":""}>{count} / {limit}</span> · {status}</small>
        <div className="article-history">
          <button aria-label="Отменить действие" disabled={!history.index || busy} onClick={()=>step(-1)}><RiArrowGoBackLine size={20}/></button>
          <button aria-label="Повторить действие" disabled={history.index===history.drafts.length-1 || busy} onClick={()=>step(1)}><RiArrowGoForwardLine size={20}/></button>
        </div>
        <button
          className="rounded-full bg-surface-secondary px-3 text-sm font-medium"
          aria-label="Предпросмотр" onClick={() => show(true)}
        >
          <span className="hidden sm:inline">Предпросмотр</span><RiEyeLine className="sm:hidden" size={18}/>
        </button>
        {(fromPost||editingPost) && submit}
      </header>
      <div className="article-scroll" onClick={() => open("")} onKeyDown={e=>{
        if (!(e.ctrlKey || e.metaKey) || e.altKey || !["KeyZ","KeyY"].includes(e.code)) return
        e.preventDefault()
        step(e.shiftKey || e.code==="KeyY" ? 1 : -1)
      }}>
        <div className="mx-auto max-w-[740px]">
          <input
            ref={cover}
            type="file"
            aria-label="Обложка статьи"
            hidden
            accept="image/jpeg,image/png,image/gif,image/webp"
            onChange={(e) => {
              setCrop(e.target.files?.[0])
              e.target.value = ""
            }}
          />
          <input
            ref={upload}
            type="file"
            aria-label="Медиафайлы статьи"
            hidden
            multiple
            accept="image/*,video/*"
            onChange={(e) => {
              void add(e.target.files)
              e.target.value = ""
            }}
          />
          {a.cover ? (
            <div className="relative">
              <VibexImage
                file={a.cover}
                onClick={() => cover.current?.click()}
                className="aspect-[5/2] w-full"
              />
              <button
                className="absolute right-3 top-3 rounded-full bg-black/60 p-2 text-white"
                aria-label="Удалить обложку"
                onClick={() => update({ ...a, cover: undefined })}
              >
                <RiCloseLine size={18} />
              </button>
            </div>
          ) : (
            <button
              className="flex aspect-[5/2] w-full flex-col items-center justify-center gap-2 bg-surface-secondary text-sm text-text-secondary"
              disabled={busy}
              onClick={() => cover.current?.click()}
            >
              <RiImageAddLine size={28} />
              Добавить обложку
            </button>
          )}
          <div className="article-body px-5 pb-14">
            <textarea
              ref={(el) => {
                if (el) {
                  el.style.height = "auto"
                  el.style.height = el.scrollHeight + "px"
                }
              }}
              className="article-title"
              placeholder="Заголовок"
              rows={1}
              value={a.title}
              maxLength={180}
              onChange={(e) => update({ ...a, title: e.target.value })}
            />
            <p className="mb-5 text-xs text-text-secondary">
              {me.firstName} · {excerpt(a).split(/\s+/).filter(Boolean).length} сл.
            </p>
            {a.blocks.map((b, i) => (
              <div key={b.id} id={"piece-" + b.id} className="article-piece">
                {b.kind === "html" ? (
                  <TextArea key={history.restore}
                    b={b}
                    focus={(el) => {
                      field.current = el
                      anchor.current = b.id
                    }}
                    change={(text) => change(b.id, { text })}
                  />
                ) : b.kind==="fold" ? <>
                  <div onFocus={()=>{anchor.current=b.id;field.current=null}}>
                    <FoldEditor b={b} change={patch=>change(b.id,patch)}/>
                  </div>
                  <div className="flex justify-end items-center gap-4 py-2 text-sm text-text-secondary">
                    <button aria-label="Выше" onClick={()=>move(i,-1)}>↑</button>
                    <button aria-label="Ниже" onClick={()=>move(i,1)}>↓</button>
                    <button aria-label="Удалить блок" onClick={()=>removeBlock(i)}><Trash size={18}/></button>
                  </div>
                </> : b.kind==="quote"||b.kind==="pull"?<>
                  <Quote b={b} edit={patch=>change(b.id,patch)}/>
                  <div className="flex justify-end items-center gap-4 py-2 text-sm text-text-secondary">
                   <label className="mr-auto flex items-center gap-2">Цвет обводки<input type="color" className="w-8 h-7" value={b.accent||"#3985fa"} onChange={e=>change(b.id,{accent:e.target.value})}/></label>
                   <button aria-label="Выше" onClick={()=>move(i,-1)}>↑</button><button aria-label="Ниже" onClick={()=>move(i,1)}>↓</button>
                   <button aria-label="Удалить блок" onClick={()=>removeBlock(i)}><Trash size={18}/></button>
                  </div>
                </> : b.kind === "media" || b.kind === "table" || b.kind === "code" ? (
                  <BlockTools
                    b={b}
                    save={(patch) => change(b.id, patch)}
                    move={(step) => move(i, step)}
                    remove={() => removeBlock(i)}
                  >
                    {b.kind === "table" ? (
                      <GridTable cells={b.cells!} edit={(cells) => change(b.id, { cells })} />
                    ) : (
                      <Piece b={b} />
                    )}
                  </BlockTools>
                ) : (
                  <>
                    <Piece b={b} />
                    <div className="flex justify-end gap-4 py-2 text-sm text-text-secondary">
                      {b.kind !== "line" && (
                        <button
                          onClick={() => {
                            const text = prompt("Изменить", b.text)
                            if (
                              text?.trim() &&
                              (b.kind !== "link" || /^https?:\/\//i.test(text)) &&
                              (b.kind !== "post" || /^[a-z0-9-]+$/i.test(text))
                            )
                              change(b.id, { text })
                          }}
                        >
                          Изменить
                        </button>
                      )}
                      <button aria-label="Удалить блок" onClick={() => removeBlock(i)}>
                        <Trash size={18} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      {busy && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/20">
          <span className="rounded-xl bg-surface p-4">Сохранение…</span>
        </div>
      )}
      {cropFile && (
        <Crop
          file={cropFile}
          aspect={2.5}
          cancel={() => setCrop(undefined)}
          done={(cover) => {
            update((prev) => ({ ...prev, cover }))
            setCrop(undefined)
          }}
        />
      )}
      {menu === "Таблица" ? (
        <TablePicker cancel={() => open("")} save={(cells) => insert({ ...block("table"), cells })} />
      ) : menu === "Код" ? (
        <CodeEditor cancel={() => open("")} save={(v) => insert({ ...block("code"), ...v })} />
      ) : (
        menu && (
          <div className="article-menu bg-surface shadow-float">
            {(menu==="quotes"||menu==="plus")&&<>
              <button onClick={()=>insert(block("quote"))}>Цитата</button>
              <button onClick={()=>insert(block("pull"))}>Выносимая цитата</button>
            </>}
            {menu==="quotes"?null:menu === "plus" ? (
              <>
                <button onClick={()=>insert({...block("fold"),heading:""})}>Сворачиваемый блок</button>
                <button onClick={() => upload.current?.click()}>Медиафайлы и GIF</button>
                {["Публикация", "Предпросмотр ссылки", "Разделитель", "Код", "Таблица"].map((k) => (
                  <button key={k} onClick={() => (k === "Разделитель" ? insert(block("line")) : toggle(k))}>
                    {k}
                  </button>
                ))}
              </>
            ) : menu === "text" ? (
              [
                ["Заголовок", "h2"],
                ["Подзаголовок", "h3"],
                ["Основной текст", "p"],
              ].map(([label, tag]) => (
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  key={tag}
                  onClick={() => {
                    format("formatBlock", tag)
                    open("")
                  }}
                >
                  {label}
                </button>
              ))
            ) : (
              <>
                <strong>{menu}</strong>
                <textarea
                  autoFocus
                  rows={3}
                  className="rounded-xl bg-surface-secondary p-2"
                  placeholder={menu === "Публикация" ? "Ссылка или ID поста" : menu}
                  value={value}
                  onChange={(e) => write(e.target.value)}
                />

                <button className="article-cta" onClick={addSpecial}>
                  Вставить
                </button>
              </>
            )}
          </div>
        )
      )}
      <div className="article-tools" onMouseDown={(e) => e.preventDefault()}>
        <button aria-label="Вставить блок" onClick={() => toggle("plus")}>
          <RiAddLine />
        </button>
        <button aria-label="Жирный" onClick={() => format("bold")}>
          <b>B</b>
        </button>
        <button aria-label="Курсив" onClick={() => format("italic")}>
          <i>I</i>
        </button>
        <button aria-label="Зачёркнутый" onClick={() => format("strikeThrough")}>
          <s>S</s>
        </button>
        <button className="text-sm" onClick={() => toggle("text")}>
          Основной текст ⌄
        </button>
        <button aria-label="Цитата" onClick={() => toggle("quotes")}>
          <RiDoubleQuotesL size={19} />
        </button>
        <button aria-label="Список" onClick={() => format("insertUnorderedList")}>
          <RiListUnordered size={20} />
        </button>
        <button aria-label="Нумерация" onClick={() => format("insertOrderedList")}>
          <RiListOrdered size={20} />
        </button>
        <button
          aria-label="Ссылка"
          onClick={() => {
            const url = prompt("Ссылка", "https://")
            if (url && /^https?:\/\//i.test(url)) format("createLink", url)
          }}
        >
          <RiLink size={18} />
        </button>
      </div>
    </Surface>
  )
}
