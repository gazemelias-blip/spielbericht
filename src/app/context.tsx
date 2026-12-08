import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import type { TeamData } from '../db/assemble'
import type { Ctx } from '../db/actions'
import type { TeamRow } from '../db/db'

export type SheetRender = (close: () => void) => ReactNode

export interface App {
  ctx: Ctx
  team: TeamRow
  data: TeamData
  toast: (t: string) => void
  openSheet: (render: SheetRender) => void
  closeSheet: () => void
  /** Bestätigungsdialog (rot), z. B. vor dem Löschen */
  confirm: (o: { title: string; text: string; yes?: string; onYes: () => void | Promise<void> }) => void
  info: (o: { title: string; text: string }) => void
}

export const AppContext = createContext<App | null>(null)

export function useApp(): App {
  const a = useContext(AppContext)
  if (!a) throw new Error('useApp außerhalb von AppContext')
  return a
}
