export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024

export function documentUploadError(file: { name: string; size: number }) {
  if (!file.name.trim() || file.name.length > 200) return "Use a file name between 1 and 200 characters."
  if (!file.size) return "Choose a file that contains data."
  if (file.size > MAX_DOCUMENT_BYTES) return "Choose a file up to 50 MB."
  return null
}
