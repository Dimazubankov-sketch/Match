import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { MapPoint, VibexChatDto, VibexMessageDto } from '@voidex/shared'
import {
  RiMapPin2Line,
  RiNavigationLine,
  RiCloseLine,
  RiRadioButtonLine,
  RiArrowRightUpLine,
} from '@remixicon/react'
import { api, vibexSessionHeader } from '@/lib/api'
import { queryClient } from '@/lib/query'
import { vk } from './data'
import { style } from './voidex-style'
import './maps.css'

type Coord = Pick<MapPoint, 'lat' | 'lon'>
const coords = (p: Coord) => p.lat.toFixed(6) + ', ' + p.lon.toFixed(6)
export function mapsUrl(p: Coord, label = '') {
  const url = new URL(import.meta.env.VITE_MAPS_URL || 'https://voidex-maps.kxkxtzkrqq.chatgpt.site/')
  url.hash = new URLSearchParams({
    lat: String(p.lat),
    lon: String(p.lon),
    label: label.slice(0, 160),
  }).toString()
  return url.href
}

export function WorldMap({ point, select }: { point: Coord; select?: (p: Coord) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<import('maplibre-gl').Map | null>(null)
  const latest = useRef({ select, point })
  latest.current = { point, select }
  const [failed, fail] = useState(false)
  useEffect(() => {
    const el = box.current!
    let disposed = false,
      visible = false,
      remove = () => {}
    // Avoid retaining a WebGL context for every historical message.
    async function render() {
      if (!visible || !el.offsetWidth || map.current) return
      try {
        const [lib] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ])
        if (disposed || !visible || map.current || !el.offsetWidth) return
        const { lat, lon } = latest.current.point
        const theme = () => style(document.documentElement.dataset.theme === 'dark', false) as any
        const m = new lib.Map({
          container: el,
          style: theme(),
          center: [lon, lat],
          zoom: 15.7,
          interactive: !!select,
          attributionControl: false,
          maxZoom: 20,
          locale: {
            'Map.Title': 'Карта',
            'NavigationControl.ZoomIn': 'Приблизить',
            'NavigationControl.ZoomOut': 'Отдалить',
          },
        })
        map.current = m
        const observer = new MutationObserver(() => m.setStyle(theme()))
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme'],
        })
        const resize = new ResizeObserver(() => m.resize())
        resize.observe(el)
        remove = () => {
          if (map.current === m) {
            observer.disconnect()
            resize.disconnect()
            map.current = null
            m.remove()
          }
        }
        if (select) {
          m.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right')
          m.on('moveend', () => {
            const c = m.getCenter().wrap()
            if (Math.abs(c.lat) <= 85.051129) latest.current.select?.({ lat: c.lat, lon: c.lng })
          })
          m.on('click', (e) => m.easeTo({ center: e.lngLat, duration: 220 }))
        }
        m.on('error', (e) => {
          if (e.tile) fail(true)
        })
        m.on('sourcedata', (e) => {
          if (e.sourceId === 'world' && e.tile?.state === 'loaded') fail(false)
        })
      } catch {
        fail(true)
      }
    }
    const io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting
      if (visible) void render()
      else remove()
    })
    const size = new ResizeObserver(render)
    size.observe(el)
    io.observe(el)
    return () => {
      disposed = true
      size.disconnect()
      io.disconnect()
      remove()
    }
  }, [!!select])
  useEffect(() => {
    const m = map.current
    if (m && m.getCenter().distanceTo([point.lon, point.lat]) > 0.05)
      m.jumpTo({ center: [point.lon, point.lat] })
  }, [point.lat, point.lon])
  return (
    <div className="business-map vx-mini" data-gesture-owner="map">
      <div ref={box} className="vx-terrain" />
      <img className="vx-map-pin" alt="" src="/voidex.webp" />
      {!select && (
        <a
          className="vx-map-hit"
          aria-label="Открыть в Voidex Maps"
          target="_blank"
          rel="noreferrer"
          href={mapsUrl(
            point,
            (point as MapPoint).label || (point as Coord & { address?: string }).address,
          )}
        />
      )}
      <strong>Voidex Maps</strong>
      {failed && <small>Карта недоступна · {coords(point)}</small>}
      <div className="vx-credit">
        <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        ·{' '}
        <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">
          OpenMapTiles
        </a>{' '}
        ·{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </div>
    </div>
  )
}
function Sheet({ close, children }: { close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  return createPortal(
    <dialog
      className="geo-dialog"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === dialog.current) close()
      }}
    >
      <div>
        <header>
          <b>Voidex Maps</b>
          <button aria-label="Закрыть" onClick={close}>
            <RiCloseLine />
          </button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
export function LocationPicker({
  close,
  send,
  track,
}: {
  close: () => void
  send: (p: MapPoint) => Promise<VibexMessageDto>
  track: (m: VibexMessageDto) => void
}) {
  const [p, set] = useState<Coord>({ lat: 54.1951, lon: 37.62032 })
  const [mode, choose] = useState<MapPoint['mode']>('pin')
  const [label, name] = useState(''),
    [note, info] = useState(''),
    [busy, wait] = useState(false)
  const request = useRef(0)
  function select(point: Coord) {
    request.current++
    set(point)
    choose('pin')
    info('')
  }
  function gps(next: 'gps' | 'live') {
    const n = ++request.current
    if (!navigator.geolocation) return info('Геопозиция недоступна')
    info('Определяем геопозицию…')
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (n !== request.current) return
        set({ lat: c.latitude, lon: c.longitude })
        choose(next)
        info('')
      },
      () => {
        if (n === request.current)
          info('Нет доступа к геопозиции. Разрешите его или выберите точку на карте.')
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    )
  }
  async function submit() {
    wait(true)
    try {
      const m = await send({
        ...p,
        mode,
        label:
          mode === 'pin'
            ? label.trim() || 'Точка на карте'
            : mode === 'gps'
              ? 'Геопозиция'
              : 'Трансляция геопозиции',
      })
      if (mode === 'live') track(m)
      close()
    } catch {
      info('Не удалось отправить точку')
      wait(false)
    }
  }
  return (
    <Sheet
      close={() => {
        if (!busy) close()
      }}
    >
      <WorldMap
        point={p}
        select={(c) => {
          if (Math.abs(p.lat - c.lat) + Math.abs(p.lon - c.lon) > 1e-6) select(c)
        }}
      />
      <small>{coords(p)} · Перемещайте карту под меткой</small>
      {mode === 'pin' && (
        <input
          maxLength={160}
          placeholder="Название места"
          value={label}
          onChange={(e) => name(e.target.value)}
        />
      )}
      <button aria-pressed={mode === 'gps'} onClick={() => gps('gps')}>
        <RiNavigationLine />
        Моё местоположение
      </button>
      <button aria-pressed={mode === 'live'} onClick={() => gps('live')}>
        <RiRadioButtonLine />
        Делиться до 15 минут
      </button>
      {mode === 'live' && (
        <small>
          Пока открыт этот чат. При выходе трансляция останавливается. После окончания точка исчезнет.
        </small>
      )}
      {note && <small role="status">{note}</small>}
      <button className="geo-confirm" disabled={busy || !!note} onClick={submit}>
        <RiMapPin2Line />
        {mode === 'live'
          ? 'Начать трансляцию'
          : mode === 'gps'
            ? 'Отправить геопозицию'
            : 'Отправить точку'}
      </button>
    </Sheet>
  )
}
export function LocationCard({ message: m }: { message: VibexMessageDto }) {
  const p = m.location!
  const [error, fail] = useState(false)
  const live = p.mode === 'live'
  return (
    <div className="geo-message">
      <WorldMap point={p} />
      <a href={mapsUrl(p, p.label)} target="_blank" rel="noreferrer">
        {p.label}
        <RiArrowRightUpLine size={17} />
      </a>
      <small>{coords(p)}</small>
      {live && (
        <small>
          Обновлено в {new Date(p.updatedAt).toLocaleTimeString('ru')} · до{' '}
          {new Date(p.until!).toLocaleTimeString('ru')}
        </small>
      )}
      {live && m.mine && (
        <button
          onClick={async () => {
            try {
              await api.post('/api/vibex/chats/' + m.conversationId + '/location/' + m.id, {
                stop: true,
              })
              window.dispatchEvent(new CustomEvent('match-stop-location', { detail: m.id }))
              void queryClient.invalidateQueries({ queryKey: vk.messages(m.conversationId) })
            } catch {
              fail(true)
            }
          }}
        >
          Остановить трансляцию
        </button>
      )}
      {error && <small>Не удалось остановить. Повторите попытку.</small>}
    </div>
  )
}
export function useBroadcast(chatId: string) {
  const [message, track] = useState<VibexMessageDto | null>(null)
  useEffect(() => {
    if (!message || message.conversationId !== chatId) return
    const url = '/api/vibex/chats/' + chatId + '/location/' + message.id
    const headers = { 'Content-Type': 'application/json', ...vibexSessionHeader() }
    const update = (v: object) =>
      fetch(url, { method: 'POST', headers, body: JSON.stringify(v), keepalive: true })
    let last = 0,
      stopped = false
    const finish = () => {
      if (stopped) return
      stopped = true
      navigator.geolocation.clearWatch(watch)
      void update({ stop: true })
        .catch(() => {})
        .finally(() => queryClient.invalidateQueries({ queryKey: vk.messages(chatId) }))
    }
    const watch = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        if (stopped || document.hidden || Date.now() - last < 5000) return
        if (Date.now() >= message.location!.until!) return finish()
        last = Date.now()
        void update({ lat: c.latitude, lon: c.longitude })
          .then((r) => {
            if (!r.ok) finish()
          })
          .catch(() => {})
      },
      (e) => {
        if (e.code === 1) finish()
      },
      { enableHighAccuracy: true, maximumAge: 4000 },
    )
    const timer = setTimeout(finish, Math.max(0, message.location!.until! - Date.now()))
    const stop = (e: Event) => {
      if ((e as CustomEvent).detail === message.id) {
        stopped = true
        navigator.geolocation.clearWatch(watch)
        track(null)
      }
    }
    window.addEventListener('match-stop-location', stop)
    window.addEventListener('pagehide', finish)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', finish)
      window.removeEventListener('match-stop-location', stop)
      finish()
    }
  }, [message, chatId])
  return track
}
function incoming() {
  const q = new URLSearchParams(location.hash.slice(1))
  if (q.get('share') !== 'point' || !q.get('lat') || !q.get('lon')) return null
  const lat = Number(q.get('lat')),
    lon = Number(q.get('lon'))
  if (!(Math.abs(lat) <= 85.051129 && Math.abs(lon) <= 180)) return null
  return {
    lat,
    lon,
    label: q.get('label')?.trim().slice(0, 160) || 'Точка на карте',
    mode: 'pin' as const,
  }
}
export function ReceivePoint({ chats, open }: { chats?: VibexChatDto[]; open: (id: string) => void }) {
  const [point, show] = useState(incoming)
  const [selected, pick] = useState(''),
    [busy, wait] = useState(false),
    [failed, error] = useState(false)
  useEffect(() => {
    if (point) history.replaceState(null, '', location.pathname + location.search)
  }, [point])
  if (!point) return null
  const options = chats?.filter((c) => !c.blocked) ?? []
  return (
    <Sheet close={() => show(null)}>
      <WorldMap point={point} />
      <b>{point.label}</b>
      <small>{coords(point)}</small>
      <select value={selected} onChange={(e) => pick(e.target.value)}>
        <option value="">Выберите чат</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.peer?.name || c.group?.title}
          </option>
        ))}
      </select>
      {chats && !options.length && <small>Сначала откройте переписку в Match</small>}
      {failed && <small>Сообщение не отправлено</small>}
      <button
        className="geo-confirm"
        disabled={busy || !selected}
        onClick={async () => {
          wait(true)
          try {
            await api.post('/api/vibex/chats/' + selected + '/messages', {
              text: point.label,
              location: point,
            })
            void queryClient.invalidateQueries({ queryKey: vk.messages(selected) })
            void queryClient.invalidateQueries({ queryKey: vk.chats })
            show(null)
            open(selected)
          } catch {
            error(true)
            wait(false)
          }
        }}
      >
        Отправить точку
      </button>
    </Sheet>
  )
}
