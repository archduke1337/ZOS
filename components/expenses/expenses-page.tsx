"use client"

import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TableSkeleton, ChartSkeleton } from "@/components/dashboard/loading-skeleton"
import { useExpenses, useProjects } from "@/hooks/use-data"
import { createExpense, deleteExpense } from "@/lib/appwrite/data-actions"
import type { Expense } from "@/lib/appwrite/types"
import { Plus, DollarSign, TrendingUp, TrendingDown, Wallet, Filter, Loader2, Trash2, Eye, MoreHorizontal, Calendar, FolderKanban } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { expenseSchema } from "@/lib/validations/expense"

const categories = [
  // Development & Design
  "Development",
  "Design",
  "UI/UX",
  "Frontend",
  "Backend",
  "Mobile Development",
  "Web Development",
  "API Development",

  // Creative & Media
  "Video Editing",
  "Audio Editing",
  "Motion Graphics",
  "Animation",
  "Photography",
  "Graphic Design",
  "3D Modeling",
  "Illustration",

  // Digital Assets
  "Domains",
  "SSL Certificates",
  "Stock Photos",
  "Stock Videos",
  "Stock Audio",
  "Fonts & Typography",
  "Icons & Graphics",
  "Templates",

  // Infrastructure & Hosting
  "Hosting/Server",
  "Cloud Services",
  "CDN Services",
  "Database",
  "Storage",
  "Backup Services",
  "Email Hosting",
  "DNS Services",

  // Software & Tools
  "Software Licenses",
  "SaaS Subscriptions",
  "Tools & Plugins",
  "IDE & Dev Tools",
  "Design Software",
  "Project Management",
  "Communication Tools",
  "Analytics Tools",

  // Marketing & Advertising
  "Advertising",
  "Google Ads",
  "Facebook Ads",
  "Instagram Ads",
  "LinkedIn Ads",
  "Social Media Ads",
  "SEO",
  "Content Marketing",
  "Email Marketing",
  "Influencer Marketing",
  "PR & Outreach",

  // Human Resources
  "Freelancers",
  "Contractors",
  "Training",
  "Team Salaries",
  "Bonus & Incentives",
  "Recruitment",
  "HR Services",

  // QA & Testing
  "Testing",
  "QA",
  "Bug Tracking",
  "User Testing",
  "Performance Testing",

  // Equipment & Hardware
  "Equipment",
  "Hardware",
  "Computers",
  "Monitors",
  "Peripherals",
  "Camera Equipment",
  "Audio Equipment",

  // Office & Overhead
  "Office Rent",
  "Coworking Space",
  "Utilities",
  "Internet",
  "Phone",
  "Office Supplies",
  "Furniture",

  // Legal & Compliance
  "Legal Fees",
  "Accounting",
  "Insurance",
  "Compliance",
  "Licenses & Permits",
  "Trademark & Copyright",

  // Travel & Meetings
  "Travel",
  "Accommodation",
  "Meals",
  "Meetings",
  "Client Entertainment",
  "Events & Conferences",

  // Maintenance & Support
  "Maintenance",
  "Technical Support",
  "Customer Support",
  "Infrastructure Maintenance",

  // Other
  "Bank Charges",
  "Payment Processing",
  "Refunds",
  "Miscellaneous",
  "Other",
]

export function ExpensesPage() {
  const { expenses, isLoading, mutate } = useExpenses()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [selectedProject, setSelectedProject] = useState<string>("all")
  const [addExpenseOpen, setAddExpenseOpen] = useState(false)
  const [newExpenseProject, setNewExpenseProject] = useState("")
  const [newExpenseCategory, setNewExpenseCategory] = useState("")
  const [newExpenseDescription, setNewExpenseDescription] = useState("")
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null)
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const filteredExpenses =
    selectedProject === "all" ? expenses : expenses.filter((e) => e.projectId === selectedProject)

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
      amount,
    )
  }

  const getProjectName = (projectId: string) => {
    return projects.find((p) => p.$id === projectId)?.name || "Unknown Project"
  }

  const getProjectBudgetData = () => {
    return projects.slice(0, 4).map((project) => {
      const projectExpenses = expenses.filter((e) => e.projectId === project.$id)
      const totalExpenses = projectExpenses.reduce((acc, e) => acc + e.amount, 0)
      return {
        id: project.$id,
        name: project.name,
        budget: project.budget,
        spent: project.spent || 0,
        expenses: totalExpenses,
        profit: project.budget - (project.spent || 0),
      }
    })
  }

  const projectBudgets = getProjectBudgetData()

  const totalExpenses = filteredExpenses.reduce((acc, e) => acc + e.amount, 0)
  const totalBudget =
    selectedProject === "all"
      ? projects.reduce((acc, p) => acc + p.budget, 0)
      : projects.find((p) => p.$id === selectedProject)?.budget || 0

  const handleAddExpense = async (formData: FormData) => {
    // Build validation object
    const validationData = {
      projectId: newExpenseProject,
      category: newExpenseCategory,
      amount: Number(formData.get("amount")),
    }

    // Validate using Zod
    const result = expenseSchema.safeParse(validationData)

    if (!result.success) {
      const errorMessages = result.error.issues.map(issue => issue.message).join(", ")
      toast({
        title: "Validation Error",
        description: errorMessages,
        variant: "destructive",
      })
      return
    }

    formData.set("projectId", newExpenseProject)
    formData.set("category", newExpenseCategory)
    formData.set("description", newExpenseDescription)

    startTransition(async () => {
      try {
        await createExpense(formData)

        await mutate()
        setAddExpenseOpen(false)
        setNewExpenseProject("")
        setNewExpenseCategory("")
        setNewExpenseDescription("")
        toast({
          title: "Success",
          description: "Expense added successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to add expense",
          variant: "destructive",
        })
      }
    })
  }

  const handleViewExpense = (expense: Expense) => {
    setViewingExpense(expense)
    setViewModalOpen(true)
  }

  const handleDeleteExpense = async (id: string) => {
    startTransition(async () => {
      try {
        await deleteExpense(id)
        await mutate()
        toast({
          title: "Success",
          description: "Expense deleted successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete expense",
          variant: "destructive",
        })
      }
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Expenses</h1>
          <p className="text-muted-foreground">Track project expenses and profitability</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
        <Card>
          <CardContent className="p-6">
            <TableSkeleton rows={5} />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Expenses</h1>
          <p className="text-muted-foreground">Track project expenses and profitability</p>
        </div>
        <Dialog open={addExpenseOpen} onOpenChange={setAddExpenseOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" />
              Add Expense
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <form action={handleAddExpense}>
              <DialogHeader>
                <DialogTitle>Add Expense</DialogTitle>
                <DialogDescription>Record a new project expense</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Project *</Label>
                  <Select value={newExpenseProject} onValueChange={setNewExpenseProject}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select project" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.$id} value={project.$id}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Amount *</Label>
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input name="amount" type="number" step="0.01" min="0.01" placeholder="0.00" className="pl-9" required />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label>Category *</Label>
                    <Select value={newExpenseCategory} onValueChange={setNewExpenseCategory}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="max-h-[200px]">
                        {categories.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>Description (Optional)</Label>
                  <Textarea
                    value={newExpenseDescription}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNewExpenseDescription(e.target.value)}
                    placeholder="Add notes about this expense..."
                    rows={2}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="submit"
                  className="bg-primary hover:bg-primary/90"
                  disabled={isPending || !newExpenseProject || !newExpenseCategory}
                >
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    "Add Expense"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Budget vs Actual Dashboard */}
      {projectBudgets.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {projectBudgets.map((project) => {
            const budgetUsed = project.budget > 0 ? ((project.spent + project.expenses) / project.budget) * 100 : 0
            const isOverBudget = budgetUsed > 100

            return (
              <Card key={project.id} className={isOverBudget ? "border-destructive/50" : ""}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium truncate">{project.name}</CardTitle>
                    {isOverBudget && <TrendingDown className="h-4 w-4 text-destructive" />}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Budget: {formatCurrency(project.budget)}</span>
                      <span className={isOverBudget ? "text-destructive" : "text-green-500"}>
                        {Math.round(budgetUsed)}%
                      </span>
                    </div>
                    <Progress
                      value={Math.min(budgetUsed, 100)}
                      className={`h-3 ${isOverBudget ? "[&>div]:bg-destructive" : "[&>div]:bg-primary"}`}
                    />
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2 rounded bg-muted/50">
                        <p className="text-muted-foreground">Spent</p>
                        <p className="font-semibold">{formatCurrency(project.spent)}</p>
                      </div>
                      <div className="p-2 rounded bg-muted/50">
                        <p className="text-muted-foreground">Expenses</p>
                        <p className="font-semibold">{formatCurrency(project.expenses)}</p>
                      </div>
                    </div>
                    <div
                      className={`flex items-center justify-between p-2 rounded ${project.profit > 0 ? "bg-green-500/10" : "bg-destructive/10"}`}
                    >
                      <span className="text-xs font-medium">Profit</span>
                      <span className={`font-bold ${project.profit > 0 ? "text-green-500" : "text-destructive"}`}>
                        {formatCurrency(project.profit)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <DollarSign className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Expenses</p>
              <p className="text-2xl font-bold">{formatCurrency(totalExpenses)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-green-500/10 flex items-center justify-center">
              <TrendingUp className="h-6 w-6 text-green-500" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Budget</p>
              <p className="text-2xl font-bold">{formatCurrency(totalBudget)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter */}
      <div className="flex gap-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="gap-2 bg-transparent">
              <Filter className="h-4 w-4" />
              {selectedProject === "all" ? "All Projects" : getProjectName(selectedProject)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => setSelectedProject("all")}>All Projects</DropdownMenuItem>
            {projects.map((project) => (
              <DropdownMenuItem key={project.$id} onClick={() => setSelectedProject(project.$id)}>
                {project.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Expenses Table */}
      <Card>
        <CardContent className="p-0">
          {filteredExpenses.length === 0 ? (
            <div className="p-12 text-center">
              <Wallet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-medium mb-2">No expenses recorded</h3>
              <p className="text-sm text-muted-foreground mb-4">Start tracking your project expenses</p>
              <Button onClick={() => setAddExpenseOpen(true)} className="bg-primary hover:bg-primary/90">
                <Plus className="h-4 w-4 mr-2" />
                Add First Expense
              </Button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Project</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredExpenses.map((expense) => (
                      <TableRow key={expense.$id}>
                        <TableCell className="font-medium">{getProjectName(expense.projectId)}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 rounded-full text-xs bg-muted">{expense.category}</span>
                        </TableCell>
                        <TableCell className="font-semibold">{formatCurrency(expense.amount)}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(expense.$createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => handleViewExpense(expense)}>
                                <Eye className="h-4 w-4 mr-2" />
                                View Details
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => handleDeleteExpense(expense.$id)}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3 p-4">
                {filteredExpenses.map((expense) => (
                  <Card key={expense.$id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-medium">{getProjectName(expense.projectId)}</p>
                          <span className="px-2 py-0.5 rounded-full text-xs bg-muted">{expense.category}</span>
                        </div>
                        <p className="font-bold text-lg">{formatCurrency(expense.amount)}</p>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{new Date(expense.$createdAt).toLocaleDateString()}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-destructive hover:text-destructive"
                          onClick={() => handleDeleteExpense(expense.$id)}
                          disabled={isPending}
                        >
                          <Trash2 className="h-3 w-3 mr-1" />
                          Delete
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* View Expense Modal */}
      <Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <DialogContent className="sm:max-w-[450px]">
          {viewingExpense && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-primary" />
                  Expense Details
                </DialogTitle>
                <DialogDescription>View expense information</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                {/* Amount */}
                <div className="text-center p-4 bg-primary/10 rounded-lg">
                  <p className="text-sm text-muted-foreground">Amount</p>
                  <p className="text-3xl font-bold text-primary">{formatCurrency(viewingExpense.amount)}</p>
                </div>

                {/* Project */}
                <div>
                  <Label className="text-sm text-muted-foreground">Project</Label>
                  <p className="mt-1 font-medium flex items-center gap-2">
                    <FolderKanban className="h-4 w-4 text-primary" />
                    {getProjectName(viewingExpense.projectId)}
                  </p>
                </div>

                {/* Category */}
                <div>
                  <Label className="text-sm text-muted-foreground">Category</Label>
                  <div className="mt-1">
                    <Badge variant="secondary">{viewingExpense.category}</Badge>
                  </div>
                </div>

                {/* Added By */}
                <div>
                  <Label className="text-sm text-muted-foreground">Added By</Label>
                  <p className="mt-1 font-medium">{viewingExpense.addedBy || "System"}</p>
                </div>

                {/* Date */}
                <div>
                  <Label className="text-sm text-muted-foreground">Date</Label>
                  <p className="mt-1 font-medium flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    {new Date(viewingExpense.$createdAt).toLocaleDateString("en-IN", {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewModalOpen(false)}>
                  Close
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    handleDeleteExpense(viewingExpense.$id)
                    setViewModalOpen(false)
                  }}
                  disabled={isPending}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
