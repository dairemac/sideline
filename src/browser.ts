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

export function download(filename: string, content: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }))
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

export async function shareSheet(text: string) {
  if (canShare()) {
    await navigator.share({ title: 'Sideline team sheet', text })
    return 'Shared team sheet'
  }
  await navigator.clipboard.writeText(text)
  return 'Copied team sheet'
}

export async function enableOffline() {
  if (!portable && import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    await navigator.serviceWorker.register('./sw.js')
    await navigator.serviceWorker.ready
    return true
  }
  return false
}
