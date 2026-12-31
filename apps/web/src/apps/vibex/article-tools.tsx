import {Trash} from "./jelly"
import { useState, useRef, useEffect, lazy, Suspense } from "react"
import {
  RiCloseLine,
  RiCheckLine,
  RiArrowUpLine,
  RiArrowDownLine,

  RiMoreFill,
  RiCropLine,
  RiCloseCircleLine,
  RiClosedCaptioningLine,
  RiEditLine,
  RiArrowRightSLine,
  RiCodeLine,
  RiFileCopyLine,
  RiAnticlockwiseLine,
  RiFlipHorizontalLine,
} from "@remixicon/react"
import type { ArticleBlock as Block, VibexFileDto as Asset } from "@voidex/shared"
import { filesApi } from "./data"
import { toast } from "@/ui/overlays"
import Cropper from "react-easy-crop"

const Highlight = lazy(() => import("./article-highlight"))
const languages: Record<string, string> = {
  plaintext: "Обычный текст",
  bash: "Bash",
  c: "C",
  cpp: "C++",
  csharp: "C#",
  css: "CSS",
  dart: "Dart",
  diff: "Diff",
  go: "Go",
  graphql: "GraphQL",
  xml: "HTML",
  java: "Java",
  javascript: "JavaScript",
  json: "JSON",
  kotlin: "Kotlin",
  markdown: "Markdown",
  php: "PHP",
  python: "Python",
  ruby: "Ruby",
  rust: "Rust",
  sql: "SQL",
  swift: "Swift",
  typescript: "TypeScript",
  yaml: "YAML",
}
export function Code({ text, language = "plaintext" }: { text: string; language?: string }) {
  const [copied, set] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      set(true)
      setTimeout(() => set(false), 1800)
    } catch {
      toast({ title: "Не удалось скопировать код", tone: "danger" })
    }
  }
  return (
    <section className="art-code">
      <header>
        <RiCodeLine size={18} />
        {languages[language]}
        <button aria-label="Копировать код" onClick={copy}>
          {copied ? (
            <>
              <RiCheckLine size={17} />
              Скопировано
            </>
          ) : (
            <RiFileCopyLine size={19} />
          )}
        </button>
      </header>
      <pre data-selectable>
        <code>
          {language === "plaintext" ? (
            text
          ) : (
            <Suspense fallback={text}>
              <Highlight language={language} text={text} />
            </Suspense>
          )}
        </code>
      </pre>
    </section>
  )
}
type Cancel = { cancel: () => void }
function Panel({
  title,
  cancel,
  children,
  action,
}: Cancel & { title: string; children: React.ReactNode; action: React.ReactNode }) {
  return (
    <div
      className="art-shade"
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) cancel()
      }}
    >
      <section role="dialog" aria-label={title} className="art-panel">
        <header>
          {title}
          <button aria-label="Закрыть" onClick={cancel}>
            <RiCloseLine />
          </button>
        </header>
        {children}
        <footer>{action}</footer>
      </section>
    </div>
  )
}
export function CodeEditor({ b, cancel, save }: Cancel & { b?: Block; save: (v: Partial<Block>) => void }) {
  const [text, set] = useState(b?.text ?? ""),
    [language, lang] = useState(b?.language || "plaintext"),
    [preview, tab] = useState(false),
    [pick, toggle] = useState(false)
  return (
    <Panel
      title="Код"
      cancel={cancel}
      action={
        <button disabled={!text.trim()} onClick={() => save({ text, language })}>
          {b ? "Сохранить" : "Вставить"}
        </button>
      }
    >
      <div className="art-tabs">
        {["Код", "Предпросмотр"].map((k, i) => (
          <button key={k} aria-pressed={preview === !!i} onClick={() => tab(!!i)}>
            {k}
          </button>
        ))}
      </div>
      <button className="art-lang" onClick={() => toggle(true)}>
        {languages[language]} ﹀
      </button>
      {pick && (
        <div className="art-picker" onClick={() => toggle(false)}>
          <div role="listbox">
            {Object.entries(languages).map(([id, label]) => (
              <button role="option" aria-selected={language === id} key={id} onClick={() => lang(id)}>
                {id === language && <RiCheckLine size={18} />}
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {preview ? (
        <Code text={text} language={language} />
      ) : (
        <textarea
          className="art-source"
          autoFocus
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Введите код"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Panel>
  )
}
export function TablePicker({ b, cancel, save }: Cancel & { b?: Block; save: (cells: string[][]) => void }) {
  const old = b?.cells || []
  const [r, row] = useState(old.length || 3),
    [c, col] = useState(old[0]?.length || 3)
  function choose(i: number) {
    row(Math.floor(i / 10) + 1)
    col((i % 10) + 1)
  }
  function apply() {
    if (
      old.some((line, i) => line.some((v, j) => (i >= r || j >= c) && v.trim())) &&
      !confirm("Ячейки за пределами таблицы будут удалены. Продолжить?")
    )
      return
    save(Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => old[i]?.[j] ?? "")))
  }
  return (
    <Panel
      title="Таблица"
      cancel={cancel}
      action={<button onClick={apply}>{b ? "Сохранить" : "Далее"}</button>}
    >
      <strong className="block text-center">
        {c} × {r}
      </strong>
      <div
        className="art-grid"
        onPointerMove={(e) => {
          if (e.buttons !== 1) return
          const rect = e.currentTarget.getBoundingClientRect()
          const n = (v: number) => Math.max(1, Math.min(10, Math.ceil(v * 10)))
          row(n((e.clientY - rect.top) / rect.height))
          col(n((e.clientX - rect.left) / rect.width))
        }}
      >
        {Array.from({ length: 100 }, (_, i) => (
          <button
            key={i}
            aria-label={(i % 10) + 1 + " × " + (Math.floor(i / 10) + 1)}
            aria-pressed={i % 10 < c && i < r * 10}
            onPointerDown={() => choose(i)}
            onClick={(e) => {
              if (!e.detail) choose(i)
            }}
          />
        ))}
      </div>
      {["Строки", "Столбцы"].map((label, i) => {
        const n = i ? c : r,
          set = i ? col : row
        return (
          <div className="art-step" key={label}>
            {label}
            <button aria-label={label + " минус"} disabled={n === 1} onClick={() => set(n - 1)}>
              −
            </button>
            <button aria-label={label + " плюс"} disabled={n === 10} onClick={() => set(n + 1)}>
              +
            </button>
          </div>
        )
      })}
    </Panel>
  )
}
export function GridTable({ cells, edit }: { cells: string[][]; edit?: (v: string[][]) => void }) {
  return (
    <div className="art-table">
      <table style={{ minWidth: cells[0].length * 85 }}>
        <tbody>
          {cells.map((line, i) => (
            <tr key={i}>
              {line.map((v, j) => (
                <td key={j}>
                  {edit ? (
                    <textarea
                      rows={Math.max(1, v.split("\n").length)}
                      aria-label={`Строка ${i + 1}, столбец ${j + 1}`}
                      value={v}
                      onChange={(e) => {
                        const next = cells.slice()
                        next[i] = line.slice()
                        next[i][j] = e.target.value
                        edit(next)
                      }}
                    />
                  ) : (
                    v
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Crop({
  file,
  aspect,
  cancel,
  done,
}: Cancel & { file: Blob; aspect?: number; done: (item: Asset) => void }) {
  const [src, url] = useState(""),
    [zoom, scale] = useState(1),
    [crop, pan] = useState({ x: 0, y: 0 }),
    [angle, rotate] = useState(0),
    [mirror, flip] = useState(false),
    [ratio, setRatio] = useState(1),
    [busy, lock] = useState(false)
  const rect = useRef<{ x: number; y: number; width: number; height: number } | null>(null)
  const [image] = useState(() => new Image())
  useEffect(() => {
    const u = URL.createObjectURL(file)
    image.src = u
    image.onload = () => {
      setRatio(image.naturalWidth / image.naturalHeight)
      url(u)
    }
    image.onerror = () => {
      toast({ title: "Не удалось открыть фото", tone: "danger" })
      cancel()
    }
    return () => {
      image.onload = null
      image.onerror = null
      URL.revokeObjectURL(u)
    }
  }, [file])
  async function apply() {
    const area = rect.current
    if (busy || !area) return
    lock(true)
    try {
      const swapped = angle % 180 !== 0
      const w = swapped ? image.naturalHeight : image.naturalWidth,
        h = swapped ? image.naturalWidth : image.naturalHeight
      const canvas = document.createElement("canvas"),
        k = Math.min(1, 2400 / Math.max(area.width, area.height))
      canvas.width = Math.max(1, Math.round(area.width * k))
      canvas.height = Math.max(1, Math.round(area.height * k))
      const ctx = canvas.getContext("2d")!
      ctx.scale(k, k)
      ctx.translate(w / 2 - area.x, h / 2 - area.y)
      ctx.scale(mirror ? -1 : 1, 1)
      ctx.rotate((angle * Math.PI) / 180)
      ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject()), "image/webp", 0.94),
      )
      done(
        await filesApi.upload(
          new File([blob], blob.type === "image/webp" ? "photo.webp" : "photo.png", { type: blob.type }),
          "post",
        ),
      )
    } catch {
      toast({ title: "Не удалось сохранить фото", tone: "danger" })
      lock(false)
    }
  }
  return (
    <div className="art-crop" onClick={(e) => e.stopPropagation()}>
      <header>
        <button aria-label="Отмена" disabled={busy} onClick={cancel}>
          <RiCloseLine />
        </button>
        {busy ? "Сохраняем…" : "Обрезать"}
        <button aria-label="Применить обрезку" disabled={busy || !src} onClick={apply}>
          <RiCheckLine />
        </button>
      </header>
      <div className="relative min-h-0 flex-1">
        {src && (
          <Cropper
            key={angle}
            image={src}
            crop={crop}
            zoom={zoom}
            rotation={angle}
            aspect={aspect ?? (angle % 180 ? 1 / ratio : ratio)}
            maxZoom={6}
            transform={`translate(${crop.x}px,${crop.y}px) scaleX(${mirror ? -1 : 1}) rotate(${angle}deg) scale(${zoom})`}
            onCropChange={pan}
            onZoomChange={scale}
            onCropAreaChange={(_, pixels) => (rect.current = pixels)}
          />
        )}
      </div>
      <input
        aria-label="Масштаб"
        type="range"
        min="1"
        max="6"
        step=".01"
        value={zoom}
        onChange={(e) => scale(+e.target.value)}
      />
      <footer>
        <button
          onClick={() => {
            pan({ x: 0, y: 0 })
            scale(1)
            rotate((angle + 270) % 360)
          }}
        >
          <RiAnticlockwiseLine />
          Повернуть
        </button>
        <button onClick={() => flip(!mirror)}>
          <RiFlipHorizontalLine />
          Отразить
        </button>
      </footer>
    </div>
  )
}

export function BlockTools({
  b,
  children,
  save,
  remove,
  move,
}: {
  b: Block
  children: React.ReactNode
  save: (v: Partial<Block>) => void
  remove: () => void
  move: (n: number) => void
}) {
  const [menu, set] = useState(""),
    [top, place] = useState(0),
    [caption, write] = useState(""),
    [photo, load] = useState<{ file: Blob; i: number }>()
  const held = useRef(false),
    timer = useRef(0),
    root = useRef<HTMLDivElement>(null)
  const files = b.files || [],
    media = b.kind === "media"
  const title = media ? "фотографии" : b.kind === "table" ? "таблицы" : "кода"
  function open() {
    const surface = root.current!.closest(".article-surface")!.getBoundingClientRect()
    place(
      Math.max(
        6,
        Math.min(surface.height - 350, root.current!.getBoundingClientRect().top - surface.top + 38),
      ),
    )
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    set("main")
  }
  function close() {
    set("")
    load(undefined)
  }
  function change(v: Partial<Block>) {
    save(v)
    close()
  }
  function drop(i: number) {
    const next = files.filter((_, j) => i !== j)
    if (next.length) change({ files: next })
    else remove()
  }
  async function edit(i: number) {
    try {
      const file = await filesApi.blob(files[i].id)
      load({ file, i })
      set("crop")
    } catch {
      toast({ title: "Не удалось открыть фото", tone: "danger" })
    }
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <div
      ref={root}
      className="art-block"
      data-block={b.kind}
      data-selected={!!menu}
      // Touch browsers can retarget the release click to the newly opened menu.
      onPointerDownCapture={() => {
        held.current = false
      }}
      onClickCapture={(e) => {
        if (held.current) {
          e.preventDefault()
          e.stopPropagation()
          held.current = false
        }
      }}
    >
      <div
        onContextMenu={(e) => {
          if (media) {
            e.preventDefault()
            held.current = true
            open()
          }
        }}
        onPointerDown={(e) => {
          held.current = false
          if (!media || !e.isPrimary) return
          timer.current = window.setTimeout(() => {
            held.current = true
            open()
          }, 500)
        }}
        onPointerUp={() => clearTimeout(timer.current)}
        onPointerCancel={() => clearTimeout(timer.current)}
        onPointerLeave={() => clearTimeout(timer.current)}
      >
        {children}
      </div>
      <button className="art-more" aria-label={"Меню " + title} onClick={open}>
        <RiMoreFill size={19} />
      </button>
      {["main", "edit", "drop"].includes(menu) && (
        <div
          className="art-shade art-dismiss"
          onClick={(e) => {
            e.stopPropagation()
            close()
          }}
        >
          <div className="art-pop" style={{ top }} onClick={(e) => e.stopPropagation()}>
            {menu === "main" ? (
              <>
                {media ? (
                  <>
                    {files.some((f) => f.kind === "image") && (
                      <button onClick={() => set("edit")}>
                        <RiCropLine />
                        Редактировать фотографию
                        <RiArrowRightSLine />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        write(b.text)
                        set("caption")
                      }}
                    >
                      <RiClosedCaptioningLine />
                      {b.text ? "Изменить" : "Добавить"} подпись
                    </button>
                    <button onClick={() => set("drop")}>
                      <RiCloseCircleLine />
                      Удалить фотографию
                      <RiArrowRightSLine />
                    </button>
                  </>
                ) : (
                  <button onClick={() => set("editor")}>
                    <RiEditLine />
                    Редактировать
                  </button>
                )}
                <hr />
                <button
                  onClick={() => {
                    move(-1)
                    close()
                  }}
                >
                  <RiArrowUpLine />
                  Переместить вверх
                </button>
                <button
                  onClick={() => {
                    move(1)
                    close()
                  }}
                >
                  <RiArrowDownLine />
                  Переместить вниз
                </button>
                <button style={{ color: "#ff585e" }} onClick={remove}>
                  <Trash />
                  Удалить
                </button>
              </>
            ) : (
              <>
                <button onClick={() => set("main")}>
                  {menu === "edit" ? "Редактировать фотографию" : "Удалить фотографию"}⌄
                </button>
                <hr />
                {files.map((f, i) => (
                  <button
                    key={i}
                    disabled={menu === "edit" && f.kind === "video"}
                    onClick={() => (menu === "drop" ? drop(i) : edit(i))}
                  >
                    {f.kind === "video" ? "Видео" : "Фото"} {i + 1}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
      {menu === "caption" && (
        <Panel
          title="Подпись"
          cancel={close}
          action={<button onClick={() => change({ text: caption.trim() })}>Готово</button>}
        >
          <textarea
            autoFocus
            className="art-source"
            placeholder="Подпись"
            value={caption}
            onChange={(e) => write(e.target.value)}
          />
        </Panel>
      )}
      {menu === "crop" && photo && (
        <Crop
          file={photo.file}
          cancel={close}
          done={(file) => change({ files: files.map((f, i) => (i === photo.i ? file : f)) })}
        />
      )}
      {menu === "editor" &&
        (b.kind === "table" ? (
          <TablePicker b={b} cancel={close} save={(cells) => change({ cells })} />
        ) : (
          <CodeEditor b={b} cancel={close} save={change} />
        ))}
    </div>
  )
}
