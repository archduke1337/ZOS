"use client"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useTimeLogs, useProjects, useTasks } from "@/hooks/use-data"
import { logTime, deleteTimeLog } from "@/lib/appwrite/data-actions"

import { useToast } from "@/hooks/use-toast"
import { localDateKey, localToday } from "@/lib/dates"
import { Plus, Clock, Timer, TrendingUp, Trash2, MoreHorizontal, Calendar } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"

function formatHours(h: number) {
  const totalMinutes = Math.round(h * 60)
  const hrs = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`
}

interface TimeLogForm {
  taskId: string
  hours: string
  description: string
  logDate: string
}

const emptyForm: TimeLogForm = { taskId: "", hours: "", description: "", logDate: "" }

export function TimeLogsPage() {
  const { projects } = useProjects()
  const { tasks } = useTasks()
  const [selectedTask, setSelectedTask] = useState<string>("")
  const [filterProject, setFilterProject] = useState<string>("all")
  const { timeLogs, isLoading, mutate } = useTimeLogs(selectedTask || undefined)
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState<TimeLogForm>({ ...emptyForm, logDate: localToday() })
  const [isPending, startTransition] = useTransition()

  const filteredTasks = useMemo(() => {
    if (filterProject === "all") return tasks
    return tasks.filter(t => t.projectId === filterProject)
  }, [tasks, filterProject])

  const stats = useMemo(() => {
    const total = timeLogs.reduce((s, l) => s + l.hours, 0)
    const today = timeLogs
      .filter(l => localDateKey(l.logDate) === localToday())
      .reduce((s, l) => s + l.hours, 0)
    const entries = timeLogs.length
    return { total, today, entries }
  }, [timeLogs])

  function handleCreate() {
    if (!form.taskId || !form.hours) {
      toast({ title: "Validation Error", description: "Task and hours are required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await logTime({
          taskId: form.taskId,
          hours: Number(form.hours),
          description: form.description || undefined,
          logDate: form.logDate ? new Date(`${form.logDate}T12:00:00`).toISOString() : undefined,
        })
        toast({ title: "Time logged", description: `${form.hours}h recorded` })
        setCreateOpen(false)
        setForm({ ...emptyForm, logDate: localToday() })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to log time"), variant: "destructive" })
      }
    })
  }

  function handleDelete(id: string) {
    if (!confirmDelete("this time log")) return
    startTransition(async () => {
      try {
        await deleteTimeLog(id)
        toast({ title: "Deleted", description: "Time log removed" })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete"), variant: "destructive" })
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Time logs" description="Time recorded against project tasks." />
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Log Time</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Log Time</DialogTitle>
              <DialogDescription>Record time spent on a task.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Project Filter</Label>
                <Select value={filterProject} onValueChange={v => { setFilterProject(v); setForm(f => ({ ...f, taskId: "" })) }}>
                  <SelectTrigger><SelectValue placeholder="All projects" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Projects</SelectItem>
                    {projects.map(p => <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Task *</Label>
                <Select value={form.taskId} onValueChange={v => setForm(f => ({ ...f, taskId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select a task" /></SelectTrigger>
                  <SelectContent>
                    {filteredTasks.map(t => <SelectItem key={t.$id} value={t.$id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Hours *</Label><Input type="number" step="0.25" min="0.25" value={form.hours} onChange={e => setForm(f => ({ ...f, hours: e.target.value }))} /></div>
                <div><Label>Date</Label><Input type="date" value={form.logDate} onChange={e => setForm(f => ({ ...f, logDate: e.target.value }))} /></div>
              </div>
              <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What did you work on?" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button onClick={handleCreate} disabled={isPending}>{isPending ? "Logging..." : "Log Time"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Task Selector */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <Label>View logs for task</Label>
            <Select value={selectedTask} onValueChange={setSelectedTask}>
              <SelectTrigger className="w-[350px]">
                <SelectValue placeholder="Select a task to view logs" />
              </SelectTrigger>
              <SelectContent>
                {tasks.map(t => <SelectItem key={t.$id} value={t.$id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {selectedTask && (
              <Button variant="ghost" size="sm" onClick={() => setSelectedTask("")}>Clear</Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      {selectedTask && (
        <div className="grid grid-cols-3 gap-4">
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Clock className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{formatHours(stats.total)}</p><p className="text-sm text-muted-foreground">Total Logged</p></div></div></CardContent></Card>
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Timer className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{formatHours(stats.today)}</p><p className="text-sm text-muted-foreground">Today</p></div></div></CardContent></Card>
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><TrendingUp className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-bold">{stats.entries}</p><p className="text-sm text-muted-foreground">Entries</p></div></div></CardContent></Card>
        </div>
      )}

      {/* Table */}
      {!selectedTask ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Select a task above to view its time logs.</CardContent></Card>
      ) : isLoading ? (
        <TableSkeleton />
      ) : timeLogs.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">No time logged for this task yet.</CardContent></Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead isRowHeader>Date</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Hours</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {timeLogs.map(log => (
                <TableRow key={log.$id}>
                  <TableCell><div className="flex items-center gap-2"><Calendar className="h-4 w-4 text-muted-foreground" />{localDateKey(log.logDate) || "—"}</div></TableCell>
                  <TableCell>{log.userName}</TableCell>
                  <TableCell><Badge variant="secondary">{formatHours(log.hours)}</Badge></TableCell>
                  <TableCell className="max-w-[300px] truncate text-muted-foreground">{log.description || "—"}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Time log actions"><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(log.$id)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
