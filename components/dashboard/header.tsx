"use client"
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
import { MobileSidebar } from "./sidebar"
import { SearchDialog } from "./search-dialog"
import { useAuth } from "@/components/auth/auth-provider"
import { signOut } from "@/lib/appwrite/auth-actions"
import { ThemeSwitcher } from "@/components/theme-switcher"
import { useActivities } from "@/hooks/use-data"
import { Search, Bell, Wifi, WifiOff, Loader2, LogOut, UserIcon, RefreshCw, CheckCircle2 } from "lucide-react"
import { useState, useEffect, useCallback } from "react"

export function Header() {
  const { user } = useAuth()
  const { activities } = useActivities(5)
  const [isOnline, setIsOnline] = useState(true)
  const [searchOpen, setSearchOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    setIsOnline(navigator.onLine)

    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)

    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  // Ctrl+K / Cmd+K keyboard shortcut
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault()
      setSearchOpen(true)
    }
  }, [])

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  const handleSignOut = () => {
    startTransition(async () => {
      await signOut()
    })
  }

  const userInitials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : "U"

  return (
    <header
      suppressHydrationWarning
      className="sticky top-0 z-50 flex h-16 items-center gap-4 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 md:px-6"
    >
      <MobileSidebar />

      <button
        onClick={() => setSearchOpen(true)}
        className="relative flex-1 max-w-md flex items-center gap-2 rounded-md bg-secondary px-3 py-2 text-sm text-muted-foreground hover:bg-secondary/80 transition-colors"
      >
        <Search className="h-4 w-4" />
        <span>Search projects, clients, tasks...</span>
        <kbd className="ml-auto hidden sm:inline-flex h-5 items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px]">
          Ctrl K
        </kbd>
      </button>

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />

      <div className="flex items-center gap-2 ml-auto" suppressHydrationWarning>
        {!isOnline && (
          <Badge variant="destructive" className="gap-1">
            <WifiOff className="h-3 w-3" />
            Offline
          </Badge>
        )}
        {isOnline && (
          <Badge variant="secondary" className="gap-1 hidden sm:flex">
            <Wifi className="h-3 w-3 text-green-500" />
            Online
          </Badge>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="h-5 w-5" />
              {activities.length > 0 && (
                <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center">
                  {Math.min(activities.length, 9)}
                </span>
              )}
              <span className="sr-only">Notifications</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <DropdownMenuLabel>Recent Activity</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {activities.length > 0 ? (
              activities.slice(0, 5).map((activity) => (
                <DropdownMenuItem key={activity.$id} className="flex flex-col items-start gap-1 py-3 cursor-default">
                  <div className="flex items-center gap-2">
                    {activity.action === "updated" && <RefreshCw className="h-3 w-3 text-blue-500" />}
                    {activity.action === "status_changed" && <CheckCircle2 className="h-3 w-3 text-green-500" />}
                    <p className="text-sm font-medium">{activity.action}: {activity.target}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    by {activity.userName} • {new Date(activity.$createdAt).toLocaleDateString()}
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
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <span className="hidden md:inline-block font-medium">{user?.name || "User"}</span>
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
                  Log out
                </>
              )}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
