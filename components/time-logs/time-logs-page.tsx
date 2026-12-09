"use client"

import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo, type FormEvent } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { DialogTrigger } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useTimeLogs, useProjects, useTasks } from "@/hooks/use-data"
import { logTime, deleteTimeLog } from "@/lib/appwrite/data-actions"

import { useToast } from "@/hooks/use-toast"
import { useRouter } from "next/navigation"
import { localDateKey, localToday, parseDateValue } from "@/lib/dates"
import { Plus, Clock, Timer, TrendingUp, Calendar, FileText } from "lucide-react"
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
  billable: boolean
}

const emptyForm: TimeLogForm = { taskId: "", hours: "", description: "", logDate: "", billable: true }

export function TimeLogsPage() {
  const { projects, isLoading: projectsLoading } = useProjects()
  const { tasks } = useTasks()
  const [selectedTask, setSelectedTask] = useState<string>("")
  const [filterProject, setFilterProject] = useState<string>("all")
  const { timeLogs, isLoading, mutate } = useTimeLogs(selectedTask || undefined)
  const { toast } = useToast()
  const router = useRouter()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [hourlyRate, setHourlyRate] = useState("")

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

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
          logDate: parseDateValue(form.logDate)?.toISOString(),
          billable: form.billable,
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

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds(ids => checked ? [...ids, id] : ids.filter(selectedId => selectedId !== id))
  }

  function handleInvoiceSelected() {
    const visibleIds = timeLogs.filter(log => selectedIds.includes(log.$id)).map(log => log.$id)
    if (visibleIds.length === 0) return
    const rate = Number(hourlyRate)
    if (!Number.isFinite(rate) || rate <= 0) {
      toast({ title: "Validation Error", description: "Enter an hourly rate greater than 0", variant: "destructive" })
      return
    }
    router.push(`/invoices?createFromTime=${visibleIds.join(",")}&rate=${rate}`)
  }

  function handleDelete(id: string) {
    if (!confirmDelete("this time log")) return
    startTransition(async () => {
      try {
        await deleteTimeLog(id)
        setSelectedIds(ids => ids.filter(selectedId => selectedId !== id))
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
        <FormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          title="Log Time"
          description="Record time spent on a task."
          pending={isPending}
          submitLabel="Log Time"
          pendingLabel="Logging..."
          onSubmit={handleCreate}
          trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Log Time</Button></DialogTrigger>}
        >
          <div className="space-y-4">
              <div>
                <Label>Project Filter</Label>
                <Select value={filterProject} onValueChange={v => { setFilterProject(v); setForm(f => ({ ...f, taskId: "" })) }} isDisabled={projectsLoading}>
                  <SelectTrigger><SelectValue placeholder={projectsLoading ? "Loading projects…" : "All projects"} /></SelectTrigger>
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><Label>Hours *</Label><Input type="number" step="0.25" min="0.25" value={form.hours} onChange={e => setForm(f => ({ ...f, hours: e.target.value }))} /></div>
                <div><Label>Date</Label><Input type="date" value={form.logDate} onChange={e => setForm(f => ({ ...f, logDate: e.target.value }))} /></div>
              </div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What did you work on?" /></div>
              <label htmlFor="tl-billable" className="flex cursor-pointer items-center gap-3">
                <input
                  id="tl-billable"
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-primary"
                  checked={form.billable}
                  onChange={e => setForm(f => ({ ...f, billable: e.target.checked }))}
                />
                <span className="text-sm">Billable — include in time-to-invoice</span>
              </label>
          </div>
        </FormDialog>
      </div>

      {/* Task Selector */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
            <Label>View logs for task</Label>
            <Select value={selectedTask} onValueChange={setSelectedTask}>
              <SelectTrigger className="w-full sm:w-[350px]">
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
          <StatCard icon={Clock} label="Total Logged" value={formatHours(stats.total)} iconClassName="h-5 w-5 text-neutral-500" />
          <StatCard icon={Timer} label="Today" value={formatHours(stats.today)} iconClassName="h-5 w-5 text-neutral-500" />
          <StatCard icon={TrendingUp} label="Entries" value={stats.entries} />
        </div>
      )}

      {/* Table */}
      {!selectedTask ? (
        <EmptyState message="Select a task above to view its time logs." />
      ) : isLoading ? (
        <TableSkeleton />
      ) : timeLogs.length === 0 ? (
        <EmptyState message="No time logged for this task yet." />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-2">
              <Label htmlFor="tl-rate">Hourly rate (₹)</Label>
              <Input id="tl-rate" type="number" min="0.01" step="0.01" className="w-40" value={hourlyRate} onChange={e => setHourlyRate(e.target.value)} placeholder="e.g. 1500" />
            </div>
            <Button onClick={handleInvoiceSelected} disabled={selectedIds.length === 0 || !hourlyRate}>
              <FileText className="h-4 w-4 mr-2" />Add selected to invoice
            </Button>
            {selectedIds.length > 0 && <p className="text-sm text-muted-foreground">{selectedIds.length} selected</p>}
          </div>
          <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10"></TableHead>
                <TableHead isRowHeader>Date</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Hours</TableHead>
                <TableHead>Billing</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {timeLogs.map(log => (
                <TableRow key={log.$id}>
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`Select time log from ${localDateKey(log.logDate) || "unknown date"}`}
                      className="h-4 w-4 accent-primary"
                      checked={selectedIds.includes(log.$id)}
                      onChange={e => toggleSelected(log.$id, e.target.checked)}
                    />
                  </TableCell>
                  <TableCell><div className="flex items-center gap-2"><Calendar className="h-4 w-4 text-muted-foreground" />{localDateKey(log.logDate) || "—"}</div></TableCell>
                  <TableCell>{log.userName}</TableCell>
                  <TableCell><Badge variant="secondary">{formatHours(log.hours)}</Badge></TableCell>
                  <TableCell>{log.billable === false ? <Badge variant="outline">Non-billable</Badge> : <Badge variant="secondary">Billable</Badge>}</TableCell>
                  <TableCell className="max-w-[300px] truncate text-muted-foreground">{log.description || "—"}</TableCell>
                  <TableCell>
                    <RowActionsMenu label="Time log actions" onDelete={() => handleDelete(log.$id)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </Card>
        </>
      )}
    </div>
  )
}
