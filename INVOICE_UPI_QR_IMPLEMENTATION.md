# Invoice Payment & UPI QR Code Implementation

> Historical design notes. Use the current Invoices screen and the Appwrite setup guide as the reference for supported workflows. Some examples and features below predate the current implementation.


## Overview
Enhanced the invoice system with support for multiple payment methods, UPI QR code generation, and company logo support for professional invoice documents.

## Features Implemented

### 1. **Payment Method Selection**
- Dropdown menu with 5 payment method options:
  - Bank Transfer
  - UPI (Unified Payments Interface)
  - Credit Card
  - Cash
  - Check
- Replaces the previous text input field
- Available in both invoice creation and edit modals

### 2. **UPI QR Code Generation**
- Generates functional UPI QR codes that can receive payments
- QR code format: `upi://pay?pa=upiid@bank&pn=name&am=amount&tr=ref&tn=note`
- Uses industry-standard QR code generation with high error correction
- Automatically displays on invoices when:
  - Payment method is set to "UPI"
  - UPI ID is provided (optional)
- Features:
  - Professional blue-bordered section with "SCAN TO PAY VIA UPI" header
  - 200x200px QR code with optimal error correction (Level H)
  - Works with all major Indian UPI apps (Google Pay, PhonePe, BHIM, etc.)

### 3. **UPI ID Field**
- Optional field for entering valid UPI IDs
- Format validation: `username@bankcode` (e.g., `user@okhdfcbank`)
- Only appears when "UPI" payment method is selected
- Validation pattern: `/^[a-zA-Z0-9._-]+@[a-zA-Z]{3,}$/`

### 4. **Company Logo Support**
- URL field for company logo image
- Available for all payment methods
- Logo appears at the top of printed/PDF invoices
- Supports external URLs with CORS handling
- Maintains aspect ratio with max height of 64px

### 5. **Invoice PDF Display & Download**
- Professional invoice layout with:
  - Company logo (top left)
  - Invoice title and number
  - Issue and due dates
  - Bill to section (client and project info)
  - Payment method details
  - Line items table with description, qty, rate, amount
  - Subtotal, tax (18%), and total calculations
  - UPI QR code section (when applicable)
  - Optional notes section
  - Thank you footer
- Download as PDF functionality using html2canvas and jsPDF
- Responsive design that works across different screen sizes

## Technical Implementation

### Database Schema Updates
**File: `lib/appwrite/types.ts`**
```typescript
export interface Invoice extends Models.Document {
  // ... existing fields ...
  upiId?: string      // UPI ID for QR code generation
  logoUrl?: string    // Company logo URL
}
```

### Form State Interface
**File: `components/invoices/invoices-page.tsx`**
```typescript
interface InvoiceFormState {
  clientId: string
  projectId: string
  invoiceNumber: string
  issueDate: string
  dueDate: string
  paymentMethod: string
  upiId: string          // New field
  logoUrl: string        // New field
  notes: string
  items: Array<{ description: string; quantity: number; rate: number }>
}
```

### New Utilities
**File: `lib/qr-utils.ts`**
- `generateUPIString(config: UPIQRConfig)`: Creates UPI payment string
- `generateUPIQRCode(config: UPIQRConfig)`: Generates QR code data URL
- `isValidUPIId(upiId: string)`: Validates UPI ID format

### New Component
**File: `components/invoices/invoice-pdf.tsx`**
- `InvoicePDF` component for rendering and downloading invoices
- Handles QR code generation with proper error handling
- PDF generation with html2canvas and jsPDF
- Professional invoice layout with styling

## Files Modified

1. **lib/appwrite/types.ts**
   - Added `upiId` and `logoUrl` fields to Invoice interface

2. **components/invoices/invoices-page.tsx**
   - Updated `InvoiceFormState` interface
   - Changed payment method from input to dropdown select
   - Added UPI ID field (conditional display)
   - Added logo URL field
   - Updated form data handling in `handleCreateInvoice`
   - Updated form reset state
   - Updated `handleSaveEdit` to include new fields

3. **components/invoices/invoice-editor.tsx**
   - Updated form state initialization
   - Changed payment method to dropdown with proper values
   - Added UPI ID field (conditional)
   - Added logo URL field (conditional)
   - Updated `handleInputChange` for new fields
   - Updated `handleSave` to include new fields

4. **lib/appwrite/data-actions.ts**
   - Updated `createInvoice` function to store upiId and logoUrl
   - Updated `updateInvoice` function to handle new fields

## New Files Created

1. **lib/qr-utils.ts**
   - UPI QR code generation utilities
   - UPI string formatting
   - UPI ID validation

2. **components/invoices/invoice-pdf.tsx**
   - Professional invoice display component
   - UPI QR code integration
   - PDF download functionality
   - Logo display support

## Dependencies Added

- `qrcode`: ^1.5.3+ (QR code generation)
- `html2canvas`: Already installed (for PDF creation)
- `jspdf`: Already installed (for PDF generation)

## UPI QR Code Details

### Payment String Format
```
upi://pay?pa=username@bankcode&pn=PayeeName&am=amount&tr=transactionRef&tn=note
```

### Parameters
- `pa` (payee address): UPI ID [REQUIRED]
- `pn` (payee name): Company/receiver name
- `am` (amount): Invoice total in rupees
- `tr` (transaction reference): Invoice number
- `tn` (transaction note): Payment description

### QR Code Specifications
- **Error Correction Level**: H (30% recovery capacity)
- **Size**: 200x200 pixels
- **Format**: PNG (transparent background)
- **Color**: Black on white

## Usage

### Creating an Invoice with UPI Payment
1. Click "New Invoice" button
2. Select payment method: "UPI"
3. Enter UPI ID (optional): `username@okhdfcbank`
4. Enter logo URL (optional): `https://example.com/logo.png`
5. Add invoice items
6. Submit form

### Viewing Invoice with QR Code
1. Open invoice details
2. If UPI is selected and UPI ID is provided, QR code appears
3. Click "Download as PDF" to generate professional invoice
4. QR code is embedded in PDF for easy sharing

## Testing the QR Code

### Live Testing (Using Test UPI ID)
- Use test UPI ID: `testmerchant@okhdfcbank`
- Scan QR code with any UPI app
- UPI payment apps will open with pre-filled details:
  - Payee: Specified company name
  - Amount: Invoice total
  - Purpose: Invoice number reference

### Validation
UPI IDs are validated using regex pattern:
```
/^[a-zA-Z0-9._-]+@[a-zA-Z]{3,}$/
```

Valid examples:
- `user@okhdfcbank`
- `merchant_123@ybl`
- `business.name@axl`

## Browser Compatibility
- Modern browsers with HTML5 Canvas support
- QR code generation: All modern browsers
- PDF download: All modern browsers (uses Blob API)
- CORS handling for external logo URLs

## Future Enhancements
- [ ] Multiple UPI IDs support
- [ ] Custom QR code styling (colors, branding)
- [ ] Invoice templates
- [ ] Email invoice with QR code
- [ ] Payment tracking integration
- [ ] Recurring invoice support
- [ ] Invoice reminders based on due date

## Security Notes
- UPI IDs are stored but validated before QR generation
- Logo URLs are fetched with CORS handling
- All invoice data is encrypted in Appwrite
- PDF generation happens client-side (no data transmitted)
- QR codes are stateless (no backend storage of payment data)

## Build Status
✅ Successfully compiled with Next.js 16.0.10 (Turbopack)
✅ All 16 routes generated successfully
✅ No TypeScript errors
✅ Ready for production deployment
