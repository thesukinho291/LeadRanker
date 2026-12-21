import type { ReactNode } from 'react'
import { useLente } from '../lib/lente'

export function Vidro({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div ref={useLente()} className={`vidro ${className}`}>{children}</div>
}
