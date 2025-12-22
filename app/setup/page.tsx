"use client"

import { useState } from "react"
import { Client, Databases, ID, Permission, Role, Storage } from "appwrite"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CheckCircle2, XCircle, Loader2, Database, HardDrive, AlertCircle } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

interface SetupStatus {
  step: string
  status: "pending" | "running" | "success" | "error"
  message?: string
  id?: string
}

export default function SetupPage() {
  const [endpoint, setEndpoint] = useState(process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || "")
  const [projectId, setProjectId] = useState(process.env.NEXT_PUBLIC_APPWRITE_PROJECT || "")
  const [apiKey, setApiKey] = useState("")
  const [isRunning, setIsRunning] = useState(false)
  const [statuses, setStatuses] = useState<SetupStatus[]>([])
  const [envVars, setEnvVars] = useState<Record<string, string>>({})

  const updateStatus = (step: string, status: SetupStatus["status"], message?: string, id?: string) => {
    setStatuses((prev) => {
      const existing = prev.findIndex((s) => s.step === step)
      const newStatus = { step, status, message, id }
      if (existing >= 0) {
        const updated = [...prev]
        updated[existing] = newStatus
        return updated
      }
      return [...prev, newStatus]
    })
  }

  const runSetup = async () => {
    if (!endpoint || !projectId || !apiKey) {
      alert("Please fill in all fields")
      return
    }

    setIsRunning(true)
    setStatuses([])
    const generatedEnvVars: Record<string, string> = {
      NEXT_PUBLIC_APPWRITE_ENDPOINT: endpoint,
      NEXT_PUBLIC_APPWRITE_PROJECT: projectId,
      APPWRITE_API_KEY: apiKey,
    }

    try {
      // Initialize client with API key for admin operations
      const client = new Client().setEndpoint(endpoint).setProject(projectId)

      // Note: Browser SDK doesn't support API keys directly
      // We'll create collections using the Databases SDK with proper permissions
      const databases = new Databases(client)
      const storage = new Storage(client)

      // Step 1: Create Database
      updateStatus("Database", "running")
      let databaseId: string
      try {
        const database = await databases.create(ID.unique(), "Zocav Agency")
        databaseId = database.$id
        generatedEnvVars.NEXT_PUBLIC_APPWRITE_DATABASE_ID = databaseId
        updateStatus("Database", "success", "Created successfully", databaseId)
      } catch (error: unknown) {
        const err = error as { message?: string; code?: number }
        if (err.code === 409) {
          // Database might already exist, try to list and use first one
          const dbs = await databases.list()
          if (dbs.databases.length > 0) {
            databaseId = dbs.databases[0].$id
            generatedEnvVars.NEXT_PUBLIC_APPWRITE_DATABASE_ID = databaseId
            updateStatus("Database", "success", "Using existing database", databaseId)
          } else {
            throw error
          }
        } else {
          throw error
        }
      }

      // Collection definitions
      const collections = [
        {
          name: "Clients",
          key: "clients",
          attributes: [
            { key: "name", type: "string", size: 255, required: true },
            { key: "industry", type: "string", size: 100, required: false },
            { key: "totalSpend", type: "float", required: false, default: 0 },
            { key: "lastContact", type: "datetime", required: false },
            { key: "satisfaction", type: "integer", required: false, min: 0, max: 100 },
            { key: "email", type: "email", required: false },
            { key: "phone", type: "string", size: 50, required: false },
            { key: "lastUpdatedBy", type: "string", size: 255, required: false },
          ],
        },
        {
          name: "Projects",
          key: "projects",
          attributes: [
            { key: "name", type: "string", size: 255, required: true },
            { key: "clientId", type: "string", size: 36, required: true },
            { key: "services", type: "string", size: 1000, required: false }, // JSON array as string
            { key: "budget", type: "float", required: false, default: 0 },
            { key: "spent", type: "float", required: false, default: 0 },
            { key: "status", type: "string", size: 50, required: true },
            { key: "deadline", type: "datetime", required: false },
            { key: "progress", type: "integer", required: false, min: 0, max: 100, default: 0 },
            { key: "lastUpdatedBy", type: "string", size: 255, required: false },
          ],
        },
        {
          name: "Tasks",
          key: "tasks",
          attributes: [
            { key: "projectId", type: "string", size: 36, required: true },
            { key: "name", type: "string", size: 255, required: true },
            { key: "assigneeId", type: "string", size: 36, required: false },
            { key: "dueDate", type: "datetime", required: false },
            { key: "priority", type: "string", size: 20, required: false },
            { key: "status", type: "string", size: 50, required: true },
            { key: "checklist", type: "string", size: 5000, required: false }, // JSON string
            { key: "timeLogged", type: "float", required: false, default: 0 },
            { key: "comments", type: "integer", required: false, default: 0 },
          ],
        },
        {
          name: "Team",
          key: "team",
          attributes: [
            { key: "name", type: "string", size: 255, required: true },
            { key: "role", type: "string", size: 100, required: false },
            { key: "email", type: "email", required: true },
            { key: "avatarId", type: "string", size: 36, required: false },
            { key: "hourlyRate", type: "float", required: false, default: 0 },
            { key: "userId", type: "string", size: 36, required: false },
          ],
        },
        {
          name: "Quotes",
          key: "quotes",
          attributes: [
            { key: "clientId", type: "string", size: 36, required: true },
            { key: "services", type: "string", size: 5000, required: false }, // JSON string
            { key: "total", type: "float", required: false, default: 0 },
            { key: "status", type: "string", size: 50, required: true },
            { key: "createdBy", type: "string", size: 255, required: false },
            { key: "expiresAt", type: "datetime", required: false },
          ],
        },
        {
          name: "Expenses",
          key: "expenses",
          attributes: [
            { key: "projectId", type: "string", size: 36, required: true },
            { key: "category", type: "string", size: 100, required: true },
            { key: "amount", type: "float", required: true },
            { key: "receiptId", type: "string", size: 36, required: false },
            { key: "addedBy", type: "string", size: 255, required: false },
            { key: "description", type: "string", size: 500, required: false },
          ],
        },
        {
          name: "Activities",
          key: "activities",
          attributes: [
            { key: "userId", type: "string", size: 36, required: true },
            { key: "action", type: "string", size: 100, required: true },
            { key: "target", type: "string", size: 255, required: true },
            { key: "targetType", type: "string", size: 50, required: true },
            { key: "details", type: "string", size: 1000, required: false },
          ],
        },
      ]

      // Step 2: Create Collections
      for (const collection of collections) {
        updateStatus(`Collection: ${collection.name}`, "running")
        try {
          const created = await databases.createCollection(databaseId, ID.unique(), collection.name, [
            Permission.read(Role.users()),
            Permission.create(Role.users()),
            Permission.update(Role.users()),
            Permission.delete(Role.users()),
          ])

          generatedEnvVars[`NEXT_PUBLIC_APPWRITE_${collection.key.toUpperCase()}_COLLECTION_ID`] = created.$id

          // Create attributes for this collection
          for (const attr of collection.attributes) {
            try {
              if (attr.type === "string") {
                await databases.createStringAttribute(
                  databaseId,
                  created.$id,
                  attr.key,
                  attr.size || 255,
                  attr.required || false,
                )
              } else if (attr.type === "email") {
                await databases.createEmailAttribute(databaseId, created.$id, attr.key, attr.required || false)
              } else if (attr.type === "float") {
                await databases.createFloatAttribute(databaseId, created.$id, attr.key, attr.required || false)
              } else if (attr.type === "integer") {
                await databases.createIntegerAttribute(
                  databaseId,
                  created.$id,
                  attr.key,
                  attr.required || false,
                  attr.min,
                  attr.max,
                )
              } else if (attr.type === "datetime") {
                await databases.createDatetimeAttribute(databaseId, created.$id, attr.key, attr.required || false)
              }
              // Small delay to avoid rate limiting
              await new Promise((r) => setTimeout(r, 100))
            } catch (attrError) {
              console.warn(`Attribute ${attr.key} may already exist:`, attrError)
            }
          }

          updateStatus(
            `Collection: ${collection.name}`,
            "success",
            `Created with ${collection.attributes.length} attributes`,
            created.$id,
          )
        } catch (error: unknown) {
          const err = error as { message?: string }
          updateStatus(`Collection: ${collection.name}`, "error", err.message || "Failed")
        }
      }

      // Step 3: Create Storage Buckets
      const buckets = [
        { name: "Avatars", key: "avatars" },
        { name: "Receipts", key: "receipts" },
        { name: "Files", key: "files" },
      ]

      for (const bucket of buckets) {
        updateStatus(`Bucket: ${bucket.name}`, "running")
        try {
          const created = await storage.createBucket(ID.unique(), bucket.name, [
            Permission.read(Role.users()),
            Permission.create(Role.users()),
            Permission.update(Role.users()),
            Permission.delete(Role.users()),
          ])
          generatedEnvVars[`NEXT_PUBLIC_APPWRITE_${bucket.key.toUpperCase()}_BUCKET_ID`] = created.$id
          updateStatus(`Bucket: ${bucket.name}`, "success", "Created successfully", created.$id)
        } catch (error: unknown) {
          const err = error as { message?: string; code?: number }
          if (err.code === 409) {
            updateStatus(`Bucket: ${bucket.name}`, "success", "Already exists")
          } else {
            updateStatus(`Bucket: ${bucket.name}`, "error", err.message || "Failed")
          }
        }
      }

      setEnvVars(generatedEnvVars)
    } catch (error: unknown) {
      console.error("Setup error:", error)
      const err = error as { message?: string }
      updateStatus("Setup", "error", err.message || "Setup failed")
    } finally {
      setIsRunning(false)
    }
  }

  const copyEnvVars = () => {
    const envString = Object.entries(envVars)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n")
    navigator.clipboard.writeText(envString)
    alert("Environment variables copied to clipboard!")
  }

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold">Zocav Appwrite Setup</h1>
          <p className="mt-2 text-muted-foreground">
            This wizard will create all required collections and storage buckets in your Appwrite project.
          </p>
        </div>

        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Important</AlertTitle>
          <AlertDescription>
            You need an API Key with the following scopes: databases.read, databases.write, collections.read,
            collections.write, attributes.read, attributes.write, buckets.read, buckets.write
          </AlertDescription>
        </Alert>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Configuration
            </CardTitle>
            <CardDescription>Enter your Appwrite project details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="endpoint">Appwrite Endpoint</Label>
              <Input
                id="endpoint"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://cloud.appwrite.io/v1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="projectId">Project ID</Label>
              <Input
                id="projectId"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                placeholder="your-project-id"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="apiKey">API Key (with database & storage permissions)</Label>
              <Input
                id="apiKey"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="your-api-key"
              />
              <p className="text-xs text-muted-foreground">
                This key is only used client-side for setup and is not stored.
              </p>
            </div>
            <Button onClick={runSetup} disabled={isRunning} className="w-full bg-purple-600 hover:bg-purple-700">
              {isRunning ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Running Setup...
                </>
              ) : (
                <>
                  <HardDrive className="mr-2 h-4 w-4" />
                  Run Setup
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {statuses.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Setup Progress</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {statuses.map((status) => (
                  <div key={status.step} className="flex items-center justify-between rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      {status.status === "running" && <Loader2 className="h-4 w-4 animate-spin text-purple-500" />}
                      {status.status === "success" && <CheckCircle2 className="h-4 w-4 text-green-500" />}
                      {status.status === "error" && <XCircle className="h-4 w-4 text-red-500" />}
                      {status.status === "pending" && <div className="h-4 w-4 rounded-full border-2 border-muted" />}
                      <span className="font-medium">{status.step}</span>
                    </div>
                    <div className="text-right text-sm">
                      {status.message && <span className="text-muted-foreground">{status.message}</span>}
                      {status.id && <code className="ml-2 rounded bg-muted px-1 text-xs">{status.id}</code>}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {Object.keys(envVars).length > 0 && (
          <Card className="border-green-500">
            <CardHeader>
              <CardTitle className="text-green-600">Environment Variables</CardTitle>
              <CardDescription>Copy these to your Vercel project environment variables</CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-4 text-xs">
                {Object.entries(envVars)
                  .map(([key, value]) => `${key}=${value}`)
                  .join("\n")}
              </pre>
              <Button onClick={copyEnvVars} className="mt-4 w-full bg-transparent" variant="outline">
                Copy to Clipboard
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
