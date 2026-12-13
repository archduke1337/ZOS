import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Nav active state: exact match for root-ish hrefs, prefix match for sections with nested routes (detail/print pages). */
export function isActiveNavPath(pathname: string, href: string): boolean {
  if (href === "/" || href === "/portal") return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}
