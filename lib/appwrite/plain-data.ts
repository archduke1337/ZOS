/** Appwrite rows contain JSON values, including relationship objects created with null prototypes. */
export function plainAppwriteData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T
}
