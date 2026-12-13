export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024

/** SHA-256 hex of the file bytes, or null when WebCrypto is unavailable (very old browser) — uploads then proceed without a hash. */
export async function computeFileSha256(file: File): Promise<string | null> {
  try {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("")
  } catch {
    return null
  }
}

export function documentUploadError(file: { name: string; size: number }) {
  if (!file.name.trim() || file.name.length > 200) return "Use a file name between 1 and 200 characters."
  if (!file.size) return "Choose a file that contains data."
  if (file.size > MAX_DOCUMENT_BYTES) return "Choose a file up to 50 MB."
  return null
}
