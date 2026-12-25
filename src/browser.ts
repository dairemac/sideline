import { parseBackup } from './repository.ts'
import type { WorkspaceRepository } from './repository.ts'

const storageKey = 'sideline.workspace.v1'
export const portable = import.meta.env.MODE === 'portable'

export function browserRepository(): WorkspaceRepository {
  let previous: string | null
  return {
    async load() {
      previous = localStorage.getItem(storageKey)
      return previous === null ? null : parseBackup(previous)
    },
    async save(workspace) {
      if (localStorage.getItem(storageKey) !== previous) {
        throw new Error('Another tab changed this workspace. Back up your changes, then reload.')
      }
      const next = JSON.stringify(workspace)
      localStorage.setItem(storageKey, next)
      previous = next
    },
  }
}

export function download(filename: string, content: string | Blob, type = 'text/plain') {
  const blob = typeof content === 'string' ? new Blob([content], { type: `${type};charset=utf-8` }) : content
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function downloadStoredData() {
  const raw = localStorage.getItem(storageKey)
  if (raw !== null) download('sideline-recovery.json', raw, 'application/json')
}

export const printSheet = () => window.print()
export const canShare = () => typeof navigator.share === 'function'

export function canShareFile(file: File) {
  return canShare() && navigator.canShare?.({ files: [file] })
}

export async function shareSheet(content: string | File) {
  if (typeof content !== 'string') {
    await navigator.share({ title: 'Sideline team sheet', files: [content] })
    return 'Shared PDF'
  }
  if (canShare()) {
    await navigator.share({ title: 'Sideline team sheet', text: content })
    return 'Shared team sheet'
  }
  await navigator.clipboard.writeText(content)
  return 'Copied team sheet'
}

const supportsOffline = !portable && import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')

export function watchUpdates(notify: () => void) {
  if (!supportsOffline) return
  const service = navigator.serviceWorker
  let current = service.controller
  function changed() {
    if (current && service.controller && service.controller !== current) notify()
    current = service.controller
  }
  service.addEventListener('controllerchange', changed)
  return () => service.removeEventListener('controllerchange', changed)
}

export async function enableOffline() {
  if (!supportsOffline) return false
  await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
  await navigator.serviceWorker.ready
  return true
}

export async function checkForUpdates() {
  const registration = await navigator.serviceWorker.ready
  const previous = registration.active
  await registration.update()
  const next = registration.installing ?? registration.waiting ?? registration.active
  if (!next) throw new Error('Offline installation not found.')
  if (next === previous) return false
  await new Promise<void>((resolve, reject) => {
    const changed = () => {
      if (next.state !== 'activated' && next.state !== 'redundant') return
      next.removeEventListener('statechange', changed)
      if (next.state === 'activated') resolve()
      else reject(new Error('The update could not be installed.'))
    }
    next.addEventListener('statechange', changed)
    changed()
  })
  return true
}
