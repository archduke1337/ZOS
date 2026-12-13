"use client"
import { initials } from "@/lib/ui/names"
import { formatDate } from "@/lib/dates"
import { useTransition } from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { MobileSidebar } from "./sidebar"
import { SearchDialog } from "./search-dialog"
import { useAuth } from "@/components/auth/auth-provider"
import { signOut } from "@/lib/appwrite/auth-actions"
import { ThemeSwitcher } from "@/components/theme-switcher"
import { useActivities } from "@/hooks/use-data"
import { mutate as globalSWRMutate } from "swr"
import { Search, Bell, WifiOff, Loader2, LogOut, UserIcon, RefreshCw, CheckCircle2 } from "lucide-react"
import { useState, useEffect, useCallback, useSyncExternalStore } from "react"

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback)
  window.addEventListener("offline", callback)
  return () => {
    window.removeEventListener("online", callback)
    window.removeEventListener("offline", callback)
  }
}

export function Header({ workspaceName }: { workspaceName: string }) {
  const { user, loading: authLoading } = useAuth()
  const { activities, isLoading: activitiesLoading } = useActivities(5)
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  )
  const [searchOpen, setSearchOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  // Ctrl+K / Cmd+K toggles the search dialog.
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault()
      setSearchOpen(open => !open)
    }
  }, [])

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  const handleSignOut = () => {
    startTransition(async () => {
      // SWR keys carry no identity: purge the cache so the next account in
      // this tab never flashes this user's clients/invoices.
      await globalSWRMutate(() => true, undefined, { revalidate: false })
      await signOut()
    })
  }

  const userInitials = initials(user?.name)

  return (
    <header
      suppressHydrationWarning
      className="sticky top-0 z-50 flex h-16 items-center gap-2 sm:gap-4 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 md:px-6"
    >
      <MobileSidebar workspaceName={workspaceName} />

      <Button
        variant="secondary"
        onClick={() => setSearchOpen(true)}
        aria-label="Search workspace"
        className="min-w-0 max-w-md flex-1 justify-start gap-2 overflow-hidden"
      >
        <Search className="h-4 w-4" />
        <span className="truncate">Search workspace</span>
        <kbd className="ml-auto hidden sm:inline-flex h-5 items-center gap-1 rounded border bg-muted-bg px-1.5 font-mono text-[10px]">
          Ctrl K
        </kbd>
      </Button>

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />

      <div className="flex items-center gap-2 ml-auto" suppressHydrationWarning>
        {!isOnline && (
          <Badge variant="destructive" className="gap-1">
            <WifiOff className="h-3 w-3" />
            Offline
          </Badge>
        )}


        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label="Recent activity">
              <Bell className="h-5 w-5" aria-hidden="true" />
              {activities.length > 0 && (
                <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center">
                  {Math.min(activities.length, 9)}
                </span>
              )}
              <span className="sr-only">Activity</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <DropdownMenuLabel>Recent Activity</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {activitiesLoading ? (
              <div className="space-y-2 px-2 py-3" aria-busy="true" aria-label="Loading activity">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : activities.length > 0 ? (
              activities.slice(0, 5).map((activity) => (
                <DropdownMenuItem key={activity.$id} className="flex flex-col items-start gap-1 py-3 cursor-default">
                  <div className="flex items-center gap-2">
                    {activity.action === "updated" && <RefreshCw className="h-3 w-3 text-muted-foreground" />}
                    {activity.action === "status_changed" && <CheckCircle2 className="h-3 w-3 text-muted-foreground" />}
                    <p className="text-sm font-medium">{activity.action}: {activity.target}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    by {activity.userName} • {formatDate(activity.$createdAt)}
                  </p>
                  {activity.details && <p className="text-xs text-muted-foreground">{activity.details}</p>}
                </DropdownMenuItem>
              ))
            ) : (
              <DropdownMenuItem disabled className="text-center py-3">
                <p className="text-sm text-muted-foreground">No recent activity</p>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <ThemeSwitcher />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-2 h-auto py-2 px-3">
              {authLoading ? (
                <Skeleton className="h-8 w-8 rounded-full" aria-label="Loading account" />
              ) : (
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
              )}
              {authLoading ? (
                <Skeleton className="hidden h-4 w-20 md:block" aria-hidden />
              ) : (
                <span className="hidden md:inline-block font-medium">{user?.name || "User"}</span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span>{user?.name || "User"}</span>
                <span className="text-xs font-normal text-muted-foreground">{user?.email || ""}</span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <a href="/profile" className="flex items-center cursor-pointer">
                <UserIcon className="mr-2 h-4 w-4" />
                Profile
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut} disabled={isPending} className="text-destructive">
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing out...
                </>
              ) : (
                <>
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </>
              )}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
