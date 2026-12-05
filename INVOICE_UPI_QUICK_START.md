# Quick Start: Using Invoice UPI & Logo Features

> Historical design notes. Use the current Invoices screen and the Appwrite setup guide as the reference for supported workflows. Some examples and features below predate the current implementation.


## 1. Payment Method Dropdown
The payment method field in invoice creation is now a dropdown with these options:
- **Bank Transfer** (default)
- **UPI**
- **Credit Card**
- **Cash**
- **Check**

## 2. When You Select UPI
Two additional fields appear:
- **UPI ID** (optional): Enter in format `username@bankcode`
  - Example: `mycompany@okhdfcbank`
  - Example: `merchant@ybl`
- **Logo URL** (optional): Link to your company logo image
  - Example: `https://mycompany.com/logo.png`

## 3. When You Select Other Methods
One field appears:
- **Logo URL** (optional): Link to your company logo image

## 4. Invoice Display Features
### With UPI Payment Method
- ✅ UPI QR code appears on invoice (if UPI ID provided)
- ✅ QR code is scannable with any UPI app
- ✅ Customers can pay directly by scanning
- ✅ Company logo displays at top of invoice
- ✅ Invoice details show UPI ID

### With Other Payment Methods
- ✅ Invoice shows selected payment method
- ✅ Company logo displays at top
- ✅ No QR code

## 5. Download Invoice as PDF
1. Open the invoice
2. Click "Download as PDF"
3. PDF includes:
   - Company logo
   - All invoice details
   - QR code (if UPI selected)
   - Professional formatting
   - Ready to send to clients

## 6. Valid UPI ID Formats
```
username@bankcode
```

### Common Bank Codes
- **okhdfcbank** - HDFC Bank
- **ybl** - Yes Bank
- **axl** - Axis Bank
- **icic** - ICICI Bank
- **ubin** - Union Bank
- **barodampay** - Bank of Baroda

### Validation Rules
- Min 3 characters before @
- Max 60 characters before @
- Bank code: 3+ letters only
- Special chars allowed: underscore, dash, period

## 7. Logo Best Practices
- **Format**: PNG, JPG, or WebP
- **Size**: 200-500px width (recommended)
- **Aspect Ratio**: 16:9 or 4:3
- **Hosting**: Use HTTPS URLs
- **Example**: `https://cdn.example.com/logo.png`

## 8. Testing UPI QR Code
### Local Testing
Use test UPI ID: `testmerchant@okhdfcbank`

### On Mobile
1. Create invoice with UPI payment method
2. Download PDF
3. Open PDF on mobile
4. Scan QR code with UPI app
5. Payment details auto-fill

### UPI Apps That Work
- Google Pay
- PhonePe
- BHIM
- Paytm
- WhatsApp Payments
- Any RBI-approved UPI app

## 9. Troubleshooting

### QR Code Not Appearing
- Check: Did you select "UPI" payment method?
- Check: Did you enter a UPI ID?
- Solution: Re-enter UPI ID in correct format

### Logo Not Showing
- Check: Is the image URL correct?
- Check: Does the URL start with https://?
- Check: Is the hosting server accessible?
- Solution: Use a public CDN or image hosting service

### PDF Download Failed
- Check: Browser allows downloads
- Check: Sufficient disk space
- Solution: Try different browser or clear cache

## 10. Invoice Data Fields
Each invoice now stores:
```javascript
{
  paymentMethod: "UPI",        // Selected method
  upiId: "user@okhdfcbank",   // Optional UPI ID
  logoUrl: "https://...",      // Optional logo
  // ... other fields
}
```

## 11. Editing Invoices
When editing an invoice:
1. Payment method dropdown shows current selection
2. UPI and logo fields appear/hide based on payment method
3. All previous values are pre-populated
4. Save changes and invoice updates

## 12. Exporting for Accounts
When you export/share invoices:
- ✅ All payment details included
- ✅ QR code embedded in PDF
- ✅ Professional appearance with logo
- ✅ Ready for accounting software integration
- ✅ Client can print and archive

## 13. API/Integration Notes
For developers integrating with invoices:
- New fields: `upiId`, `logoUrl` in Invoice type
- QR code generated at display time (not stored)
- UPI string format: `upi://pay?pa=...&...`
- Logo fetched with CORS support

## 14. Examples

### Complete Invoice with UPI
```
Invoice #INV-001
Payment Method: UPI
UPI ID: myshop@okhdfcbank
Logo: https://mycompany.com/logo.png
[QR Code shown in blue box]
Amount: ₹5,000
Tax: ₹900
Total: ₹5,900
```

### Complete Invoice with Bank Transfer
```
Invoice #INV-002
Payment Method: Bank Transfer
Logo: https://mycompany.com/logo.png
[No QR Code]
Amount: ₹10,000
Tax: ₹1,800
Total: ₹11,800
```

## 15. Next Steps
1. ✅ Try creating an invoice with UPI payment
2. ✅ Add your company logo URL
3. ✅ Download the PDF and test
4. ✅ Share with clients
5. ✅ Track which invoices use UPI for analytics

---

**Build Status**: ✅ All features compiled and tested
**Last Updated**: December 2025
