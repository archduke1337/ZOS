import { safeRedirectPath } from "@/lib/validations/url"

/**
 * Where a just-authenticated user lands. Shared by the login and signup
 * forms, which previously each reimplemented this precedence: an invitation
 * wins (acceptance must happen while the session is fresh), then workspace
 * creation, then a sanitized `redirect` parameter, then the fallback.
 */
export function postAuthDestination(input: {
  invitation?: string
  createOrganization: boolean
  redirectPath?: string
  origin: string
  fallback: string
}): string {
  if (input.invitation) return `/invite?token=${input.invitation}`
  if (input.createOrganization) return "/organizations/new"
  return safeRedirectPath(input.redirectPath, input.origin, input.fallback)
}

/** Cross-link between the login and signup screens, preserving intent params. */
export function authHref(
  path: "/login" | "/signup",
  input: { invitation?: string; createOrganization: boolean; redirectPath?: string },
): string {
  const params = new URLSearchParams()
  if (input.invitation) params.set("invite", input.invitation)
  else if (input.createOrganization) params.set("createOrganization", "1")
  if (input.redirectPath) params.set("redirect", input.redirectPath)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}
