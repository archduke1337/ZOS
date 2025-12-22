# Appwrite Setup Guide for Zocav

## 1. Create Appwrite Project

1. Go to [Appwrite Cloud](https://cloud.appwrite.io) or your self-hosted instance
2. Create a new project named "Zocav"
3. Note down your **Project ID**

## 2. Create API Key

1. Go to **Overview** → **Integrations** → **API Keys**
2. Create a new API key with these scopes:
   - `databases.read`, `databases.write`
   - `collections.read`, `collections.write`
   - `documents.read`, `documents.write`
   - `attributes.read`, `attributes.write`
   - `buckets.read`, `buckets.write`
   - `files.read`, `files.write`
   - `users.read`, `users.write`
   - `sessions.write`
3. Copy the API key secret

## 3. Environment Variables

Add these to your Vercel project (or `.env.local` for local development):

\`\`\`env
# Appwrite Configuration
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT=your-project-id
APPWRITE_API_KEY=your-api-key

# Database
NEXT_PUBLIC_APPWRITE_DATABASE_ID=zocav_db

# Collections
NEXT_PUBLIC_APPWRITE_CLIENTS_COLLECTION_ID=clients
NEXT_PUBLIC_APPWRITE_PROJECTS_COLLECTION_ID=projects
NEXT_PUBLIC_APPWRITE_TASKS_COLLECTION_ID=tasks
NEXT_PUBLIC_APPWRITE_TEAM_COLLECTION_ID=team
NEXT_PUBLIC_APPWRITE_QUOTES_COLLECTION_ID=quotes
NEXT_PUBLIC_APPWRITE_EXPENSES_COLLECTION_ID=expenses
NEXT_PUBLIC_APPWRITE_ACTIVITIES_COLLECTION_ID=activities

# Storage Buckets
NEXT_PUBLIC_APPWRITE_AVATARS_BUCKET_ID=avatars
NEXT_PUBLIC_APPWRITE_RECEIPTS_BUCKET_ID=receipts
NEXT_PUBLIC_APPWRITE_FILES_BUCKET_ID=files
\`\`\`

## 4. Run Setup Scripts

Run the schema setup script to create database and collections:

\`\`\`bash
# Set environment variables first
export APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
export APPWRITE_PROJECT_ID=your-project-id
export APPWRITE_API_KEY=your-api-key

# Run schema setup
npx ts-node scripts/setup-appwrite-schema.ts

# Run storage setup
npx ts-node scripts/setup-appwrite-storage.ts
\`\`\`

## 5. Enable Email/Password Auth

1. Go to **Auth** → **Settings**
2. Enable **Email/Password** authentication
3. Configure email templates if desired

## 6. Platform Configuration

1. Go to **Overview** → **Integrations** → **Platforms**
2. Add a **Web** platform with your domain:
   - For local development: `localhost`
   - For production: `your-domain.vercel.app`

## Collections Schema Reference

### Clients
| Field | Type | Required |
|-------|------|----------|
| name | string(255) | Yes |
| industry | string(100) | Yes |
| totalSpend | float | No |
| lastContact | datetime | No |
| satisfaction | integer(0-100) | No |
| email | email | Yes |
| phone | string(50) | No |
| lastUpdatedBy | string(255) | No |

### Projects
| Field | Type | Required |
|-------|------|----------|
| name | string(255) | Yes |
| clientId | string(36) | Yes |
| services | string[] | Yes |
| budget | float | Yes |
| spent | float | No |
| status | string(20) | Yes |
| deadline | datetime | Yes |
| progress | integer(0-100) | No |
| lastUpdatedBy | string(255) | No |

### Tasks
| Field | Type | Required |
|-------|------|----------|
| projectId | string(36) | Yes |
| name | string(255) | Yes |
| assigneeId | string(36) | No |
| dueDate | datetime | No |
| priority | string(10) | Yes |
| status | string(20) | Yes |
| checklist | string(5000) | No |
| timeLogged | float | No |
| comments | integer | No |

### Team
| Field | Type | Required |
|-------|------|----------|
| name | string(255) | Yes |
| role | string(100) | Yes |
| email | email | Yes |
| avatarId | string(36) | No |
| hourlyRate | float | No |
| userId | string(36) | No |

### Quotes
| Field | Type | Required |
|-------|------|----------|
| clientId | string(36) | Yes |
| services | string(5000) | Yes |
| total | float | Yes |
| status | string(20) | Yes |
| createdBy | string(255) | Yes |
| expiresAt | datetime | Yes |

### Expenses
| Field | Type | Required |
|-------|------|----------|
| projectId | string(36) | Yes |
| category | string(100) | Yes |
| amount | float | Yes |
| receiptId | string(36) | No |
| addedBy | string(255) | Yes |

### Activities
| Field | Type | Required |
|-------|------|----------|
| userId | string(36) | Yes |
| userName | string(255) | Yes |
| action | string(50) | Yes |
| target | string(255) | Yes |
| targetType | string(50) | Yes |
| details | string(1000) | No |
