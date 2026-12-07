# Invoice Module Enhancements

> Historical design notes. Use the current Invoices screen and the Appwrite setup guide as the reference for supported workflows. Some examples and features below predate the current implementation.


## Overview

The invoice module has been significantly enhanced with advanced tracking capabilities and editing functionality. These changes enable comprehensive invoice management with support for linking invoices to related expenses, quotes, projects, and clients.

## Features Added

### 1. Invoice Schema Extension

**New Fields Added to Invoices Collection:**
- `relatedExpenses` (String Array) - Links to expense IDs associated with the invoice
- `relatedQuotes` (String Array) - Links to quote IDs that were converted to invoices

These fields enable tracking the relationship between invoices and other business documents.

### 2. Invoice Editor Component

**File:** `components/invoices/invoice-editor.tsx`

A comprehensive editor interface for modifying existing invoices with:
- **Client & Project Selection** - Dropdown selection for changing client/project
- **Date Management** - Update issue and due dates
- **Line Items Editor** - Add, edit, or remove invoice line items
- **Dynamic Calculations** - Auto-calculates subtotal, 18% GST tax, and total
- **Payment Method Selection** - Bank Transfer, UPI, Credit Card, Cash, Check
- **Notes & Comments** - Add or modify payment terms and additional notes
- **Save/Cancel Actions** - Update changes or discard

### 3. Invoice Editing in Main Component

**File:** `components/invoices/invoices-page.tsx`

Enhanced with:
- Edit button in dropdown menu for each invoice
- Modal dialog for invoice editing
- Integration with `InvoiceEditor` component
- State management for editing workflow
- Real-time data updates after save

### 4. New Data Actions Functions

**File:** `lib/appwrite/data-actions.ts`

Added functions for comprehensive invoice management:

```typescript
// Update invoice with new data
updateInvoice(id: string, formData: FormData)

// Link expenses to an invoice
updateInvoiceExpenses(invoiceId: string, expenseIds: string[])

// Link quotes to an invoice
updateInvoiceQuotes(invoiceId: string, quoteIds: string[])

// Get all invoices for a specific project
getInvoicesByProject(projectId: string)

// Get all invoices for a specific client
getInvoicesByClient(clientId: string)
```

### 5. Enhanced Type Definitions

**File:** `lib/appwrite/types.ts`

Updated Invoice interface to include:
```typescript
relatedExpenses: string[]
relatedQuotes: string[]
```

## Usage Examples

### Creating an Invoice with Related Documents

```typescript
const formData = new FormData()
formData.append("clientId", "client-123")
formData.append("projectId", "project-456")
formData.append("items", JSON.stringify({...}))
formData.append("relatedExpenses", ["expense-1", "expense-2"])
formData.append("relatedQuotes", ["quote-789"])
await createInvoice(formData)
```

### Editing an Invoice

1. Click the **Edit** button in the invoice row dropdown menu
2. Modify any fields (client, project, items, dates, payment method, notes)
3. Click **Save Changes** to update
4. The system will automatically recalculate totals and update the database

### Linking Documents to Invoices

```typescript
// Link expenses to invoice
await updateInvoiceExpenses("invoice-123", ["expense-1", "expense-2", "expense-3"])

// Link quotes to invoice
await updateInvoiceQuotes("invoice-123", ["quote-456"])
```

### Retrieving Invoices by Context

```typescript
// Get all invoices for a project
const projectInvoices = await getInvoicesByProject("project-789")

// Get all invoices for a client
const clientInvoices = await getInvoicesByClient("client-123")
```

## UI/UX Improvements

### Invoice Table Actions
- **Edit** - Open editor modal to modify invoice
- **Download** - Export to PDF using browser print dialog
- **Mark as Sent** - Change status to "sent"
- **Mark as Paid** - Change status to "paid" and record payment date
- **Delete** - Remove invoice (with confirmation)

### Editor Modal Features
- **Form Validation** - Ensures required fields are filled
- **Real-time Calculations** - Updates totals as you edit items
- **Item Management** - Add unlimited line items, remove as needed
- **Loading States** - Shows feedback during save operations
- **Error Handling** - Clear error messages for failed operations
- **Success Notifications** - Toast alerts on successful updates

## Technical Architecture

### Data Flow for Editing

```
1. User clicks "Edit" button
   ↓
2. Invoice data fetched and loaded into editor modal
   ↓
3. User modifies invoice (items, dates, etc.)
   ↓
4. System auto-calculates totals
   ↓
5. User clicks "Save Changes"
   ↓
6. Data sent to updateInvoice() server action
   ↓
7. Appwrite database updated
   ↓
8. Related collections revalidated (via revalidatePath)
   ↓
9. UI updated with fresh data
   ↓
10. Success notification shown
```

### Data Relationships

```
Invoice
├── Client (via clientId)
├── Project (via projectId)
├── Expenses (via relatedExpenses array)
├── Quotes (via relatedQuotes array)
└── Line Items (stored as JSON in items field)
```

## Future Enhancement Opportunities

1. **Dashboard Views**
   - Invoice overview by client
   - Invoice overview by project
   - Revenue tracking and trends
   - Outstanding invoices dashboard

2. **Reporting**
   - Invoice aging report
   - Revenue by client report
   - Revenue by project report
   - Payment status reports

3. **Automation**
   - Auto-generate invoices from quotes
   - Scheduled invoice reminders
   - Automatic payment tracking
   - Invoice templates

4. **Integration**
   - Email invoice directly from app
   - Payment gateway integration
   - Accounting software sync
   - Bank reconciliation

## Database Schema

Updated Appwrite collection schema now includes:

```javascript
invoices: {
  clientId: "string",
  projectId: "string",
  invoiceNumber: "string",
  items: "string", // JSON
  subtotal: "float",
  tax: "float",
  total: "float",
  status: "string",
  issueDate: "datetime",
  dueDate: "datetime",
  paidDate: "datetime",
  paymentMethod: "string",
  notes: "string",
  relatedExpenses: "string[]", // NEW
  relatedQuotes: "string[]",   // NEW
  createdBy: "string"
}
```

## Environment Setup

Ensure these environment variables are set:
```env
NEXT_PUBLIC_APPWRITE_INVOICES_COLLECTION_ID=invoices
```

## Error Handling

The system includes comprehensive error handling:
- Validation of required fields before save
- Server-side error handling in data actions
- User-friendly error messages
- Toast notifications for errors and successes
- Logging of failed operations to activities feed

## Performance Considerations

- Line items are stored as JSON strings (efficient for Appwrite)
- Filtering operations performed on client-side (invoices already loaded)
- Real-time calculations in editor prevent unnecessary updates
- Revalidation only when necessary (after save operations)
- Lazy loading of related data (fetched when needed)

## Build Status

✅ Successfully compiles with no errors
✅ All TypeScript types properly defined
✅ All imports resolved correctly
✅ Production-ready code

---

**Last Updated:** 2024
**Version:** 2.0 (With Editor & Tracking)
