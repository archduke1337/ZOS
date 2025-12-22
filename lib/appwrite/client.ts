import { Client, Account, Databases, Storage, Avatars } from "appwrite"
import { appwriteConfig } from "./config"

// Browser client singleton
let client: Client | null = null

export function getClient(): Client {
  if (!client) {
    if (!appwriteConfig.endpoint || !appwriteConfig.projectId) {
      throw new Error(
        `Appwrite configuration missing. Check environment variables: NEXT_PUBLIC_APPWRITE_ENDPOINT and NEXT_PUBLIC_APPWRITE_PROJECT`,
      )
    }

    client = new Client().setEndpoint(appwriteConfig.endpoint).setProject(appwriteConfig.projectId)
  }
  return client
}

// Service instances
export function getAccount(): Account {
  return new Account(getClient())
}

export function getDatabases(): Databases {
  return new Databases(getClient())
}

export function getStorage(): Storage {
  return new Storage(getClient())
}

export function getAvatars(): Avatars {
  return new Avatars(getClient())
}
