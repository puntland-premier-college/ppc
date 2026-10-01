'use client'

import { useRouter } from 'next/navigation'
import type { ComponentProps } from 'react'

/**
 * Navigates like a link but keeps native <button> rendering, for buttons whose
 * styles depend on button display defaults.
 */
export function NavButton({ href, ...props }: Omit<ComponentProps<'button'>, 'onClick' | 'type'> & { href: string }) {
  const router = useRouter()
  return <button type="button" onClick={() => router.push(href)} {...props} />
}
