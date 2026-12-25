import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { Maximize, Minimize, X } from 'lucide-react'
import type { Edit, Game, Squad } from './model.ts'

export type MatchProps = {
  squad: Squad
  game: Game
  edit: Edit<Game>
  at: number
}

export function ExpandButton({ open }: { open: () => void }) {
  return <button className="btn small expand" onClick={open}><Maximize />Full screen</button>
}

export function FullScreen({ title, close, tools, children }: {
  title: string; close: () => void; tools?: ReactNode; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = dialog.current!
    const target = stage.current!
    // The modal fills the viewport and keeps focus inside even without the Fullscreen API.
    panel.showModal()
    const changed = () => { if (document.fullscreenElement !== target) close() }
    if (document.fullscreenEnabled && target.requestFullscreen && !document.fullscreenElement) {
      target.addEventListener('fullscreenchange', changed)
      target.requestFullscreen().catch(error => {
        if (target.isConnected) console.warn('Full screen unavailable; filling the browser window instead.', error)
      })
    }
    return () => {
      target.removeEventListener('fullscreenchange', changed)
      panel.close()
    }
  }, [])
  return createPortal(
    <dialog className="full-screen" ref={dialog} aria-label={title} onCancel={e => { e.preventDefault(); close() }}>
      <div className="screen-stage" ref={stage}>
        <div className="row screen-heading">
          <h2>{title}</h2>
          {tools}
          <button className="btn" onClick={close}><Minimize />Exit full screen</button>
        </div>
        <div className="screen-content">{children}</div>
      </div>
    </dialog>, document.body,
  )
}

export function Modal({ title, close, children, wide = false }: {
  title: string; close: () => void; children: ReactNode; wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog ref={ref} aria-labelledby={label} className={wide ? 'wide' : ''}
      onCancel={e => { e.preventDefault(); close() }}
      onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className="modal-body">
        <div className="split modal-heading">
          <h2 id={label}>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}><X /></button>
        </div>
        {children}
      </div>
    </dialog>, document.body,
  )
}

export function Actions({ close, label, disabled, danger }: {
  close: () => void; label: string; disabled?: boolean; danger?: boolean
}) {
  return <div className="actions">
    <button type="button" className="btn" onClick={close}>Cancel</button>
    <button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={disabled}>{label}</button>
  </div>
}

export function Confirm({ title, close, children, label, confirm, danger }: {
  title: string; close: () => void; children: ReactNode; label: string; confirm: () => void; danger?: boolean
}) {
  return <Modal title={title} close={close}>
    <form onSubmit={e => { e.preventDefault(); confirm(); close() }}>
      {children}
      <Actions close={close} label={label} danger={danger} />
    </form>
  </Modal>
}

export function Menu({ label, name, className, children }: {
  label: ReactNode; name: string; className: string; children: ReactNode
}) {
  const [open, show] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) show(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        show(false)
        ref.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return <div ref={ref} className="menu">
    <button className={className} aria-label={name} aria-expanded={open} title={name}
      onClick={() => show(!open)}>{label}</button>
    {open && <div className="menu-body" onClick={() => show(false)}>{children}</div>}
  </div>
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return <div className="empty"><div>{icon}</div><h3>{title}</h3>{children}</div>
}

export function TimeFields({ value, set, max }: { value: number; set: (value: number) => void; max: number }) {
  return <div className="pair">
    <label>Minutes<input type="number" min={0} max={Math.floor(max / 60)} value={Math.floor(value / 60)}
      onChange={e => set(Number(e.target.value) * 60 + value % 60)} required /></label>
    <label>Seconds<input type="number" min={0} max={59} value={value % 60}
      onChange={e => set(Math.floor(value / 60) * 60 + Number(e.target.value))} required /></label>
  </div>
}

const palette: Record<Squad['kit'], [string, string, string]> = {
  'Royal blue': ['#1957ca', '#0b349a', '#ffdb4d'],
  Green: ['#078650', '#005d3e', '#ffdf73'],
  Maroon: ['#992044', '#701534', '#fef3e7'],
  Red: ['#de3648', '#ae1528', '#fff'],
  'Sky blue': ['#79d2f6', '#4da2ce', '#132c53'],
  Gold: ['#ffcf39', '#e6a500', '#102e61'],
  Black: ['#283642', '#101924', '#ffc440'],
  Purple: ['#7742c1', '#492387', '#fff'],
  White: ['#ffffff', '#a9bdc5', '#17364a'],
}

export function Crest({ kit, away = false }: { kit: Squad['kit']; away?: boolean }) {
  const [primary, dark, trim] = palette[kit]
  return <svg aria-hidden="true" className="crest" viewBox="0 0 48 54">
    <path fill={dark} d="M2 6Q12 6 24 1Q36 6 46 6V25Q46 42 24 53Q2 42 2 25Z"/>
    <path fill={primary} stroke={trim} strokeWidth="2.1" d="M6 10Q14 9 24 5Q34 9 42 10V25Q42 39 24 48Q6 39 6 25Z"/>
    {away ? <path fill={trim} d="M7 16 24 27 41 16V24L24 35 7 24Z"/> :
      <path fill={trim} d="M7 23H41V30H7Z M9 34H39L36 38H12Z"/>}
    <path fill={trim} d="m24 9 1.7 3.6 4 .4-3 2.8.8 4-3.5-2.1-3.5 2.1.8-4-3-2.8 4-.4Z"/>
    <path fill={dark} opacity=".18" d="M24 6V47Q41 38 41 25V11Z"/>
  </svg>
}

const shirt = 'M22 3Q32 10 42 3L53 8Q56 9 58 14L63 24L52 30L49 25V56Q32 59 15 56V25L12 30L1 24L7 11Q8 9 11 8Z'

function Hoops({ direction, count, colour }: NonNullable<Squad['hoops']>) {
  const clip = useId()
  const vertical = direction === 'Vertical'
  // Space equal-width bands inside the torso, leaving a base-colour gap at each edge.
  const size = (vertical ? 30 : 46) / (2 * count + 1)
  return <>
    <defs><clipPath id={clip}><path d={shirt} /></clipPath></defs>
    <g className="hoops" clipPath={`url(#${clip})`} fill={palette[colour][0]}>
      {Array.from({ length: count }, (_, i) => {
        const offset = (2 * i + 1) * size
        return vertical ? <rect key={i} x={17 + offset} width={size} height="60" /> :
          <rect key={i} y={10 + offset} width="64" height={size} />
      })}
    </g>
  </>
}

export function Jersey({ design, number, keeper = false }: {
  design: Pick<Squad, 'kit' | 'hoops'>; number: number | null; keeper?: boolean
}) {
  const kit = keeper ? (['Gold', 'Black', 'Sky blue'] as const)
    .find(colour => colour !== design.kit && colour !== design.hoops?.colour)! : design.kit
  const hoops = keeper ? null : design.hoops
  const [primary, dark, trim] = palette[kit]
  const light = kit === 'Gold' || kit === 'Sky blue' || kit === 'White'
  return <svg aria-hidden="true" className="jersey" viewBox="0 0 64 60">
    <path fill={primary} stroke={dark} strokeWidth="1.4" strokeLinejoin="round" d={shirt} />
    {hoops && <Hoops {...hoops} />}
    <path fill={dark} d="M15 24V12L18 25V54L27 57L15 56Z M49 24V12L46 25V54L36 57L49 56Z M21 3Q32 5 43 3Q40 12 32 14Q24 12 21 3"/>
    <path stroke={hoops ? palette[hoops.colour][0] : trim} strokeWidth="3.2" fill="none" d="M22 3Q32 19 42 3M2 22L13 28M51 28L62 22M9 11L21 6M43 6L55 11"/>
    <path stroke="#fff" strokeWidth=".9" opacity=".6" d="M9 14L21 9M43 9L55 14"/>
    {number !== null && <text x="32" y="45" fontFamily="'Barlow Condensed', sans-serif" fontWeight="700" fontSize={number > 99 ? 24 : 31}
      paintOrder="stroke" stroke={hoops ? light ? primary : dark : 'none'} strokeWidth="4" strokeLinejoin="round"
      textAnchor="middle" fill={light ? '#102e48' : 'white'}>{number}</text>}
  </svg>
}

export function PitchIcon() {
  return <svg className="lucide" aria-hidden="true" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M12 4v16M2 9h3v6H2m20-6h-3v6h3" />
    <circle cx="12" cy="12" r="3" />
  </svg>
}

export function dateLabel(date: string, year = false) {
  return new Date(date).toLocaleDateString('en-IE', {
    weekday: 'short', day: 'numeric', month: 'short', year: year ? 'numeric' : undefined,
  })
}

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error)
