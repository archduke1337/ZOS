import "server-only"

import { appwriteConfig } from "@/lib/appwrite/config"

/**
 * Name the environment variables that make sign-in impossible.
 *
 * The login screen used to report a bare "sign-in unavailable", which is
 * indistinguishable from a wrong password or a stale dev server. Returning the
 * variable names lets an operator fix the deployment without reading source.
 * Values are never returned, only names.
 */
export function signInConfigurationIssues(): string[] {
  const missing: string[] = []
  if (!appwriteConfig.endpoint) missing.push("NEXT_PUBLIC_APPWRITE_ENDPOINT")
  if (!appwriteConfig.projectId) missing.push("NEXT_PUBLIC_APPWRITE_PROJECT")
  if (!process.env.APPWRITE_API_KEY) missing.push("APPWRITE_API_KEY")
  return missing
}
