"use client"

import { useEffect, useState, useRef } from "react"
import QRCode from "qrcode"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { generateUPIString } from "@/lib/qr-utils"
import type { Invoice } from "@/lib/appwrite/types"

interface InvoicePDFProps {
  invoice: Invoice & { clientName?: string; projectName?: string; defaultUpi?: string }
}

export function InvoicePDF({ invoice, defaultUpi }: InvoicePDFProps) {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>("")
  const [isGenerating, setIsGenerating] = useState(false)

  // Use override UPI if provided, otherwise use default
  const effectiveUpi = invoice.upi || defaultUpi

  useEffect(() => {
    // Generate UPI QR code if UPI payment method is selected and UPI is available
    if (invoice.paymentMethod === "UPI" && effectiveUpi) {
      generateQRCode()
    }
  }, [invoice.paymentMethod, effectiveUpi])

  const generateQRCode = async () => {
    try {
      const upiString = generateUPIString({
        upiId: effectiveUpi!,
        payeeName: invoice.clientName || "Company",
        amount: invoice.total,
        transactionRef: invoice.invoiceNumber,
        note: `Payment for Invoice ${invoice.invoiceNumber}`,
      })

      const dataUrl = await QRCode.toDataURL(upiString, {
        errorCorrectionLevel: "H",
        type: "image/png",
        width: 200,
        margin: 1,
        color: {
          dark: "#000000",
          light: "#FFFFFF",
        },
      })
      setQrCodeDataUrl(dataUrl)
    } catch (error) {
      console.error("Failed to generate QR code:", error)
    }
  }

  const downloadPDF = async () => {
    try {
      // Create HTML content with inline styles (no Tailwind to avoid LAB colors)
      const htmlContent = `
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 0;
              padding: 20px;
              color: #333;
              background: white;
            }
            .container {
              max-width: 800px;
              margin: 0 auto;
              background: white;
              padding: 20px;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              margin-bottom: 30px;
              padding-bottom: 20px;
              border-bottom: 2px solid #333;
            }
            .header-left h1 {
              margin: 10px 0 0 0;
              font-size: 28px;
              font-weight: bold;
              color: #6366f1;
            }
            .header-right {
              text-align: right;
            }
            .header-right p {
              margin: 5px 0;
              font-size: 14px;
              color: #666;
            }
            .invoice-number {
              font-weight: bold;
              font-size: 16px;
            }
            .bill-to {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 30px;
              margin-bottom: 30px;
            }
            .bill-to h3 {
              font-weight: bold;
              margin-bottom: 10px;
              color: #555;
            }
            .bill-to p {
              margin: 5px 0;
              font-size: 14px;
              color: #666;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin: 30px 0;
            }
            thead {
              background: #f5f5f5;
              border-bottom: 2px solid #ddd;
            }
            th {
              padding: 12px;
              text-align: left;
              font-weight: bold;
              font-size: 13px;
              color: #333;
            }
            td {
              padding: 10px 12px;
              border-bottom: 1px solid #ddd;
              font-size: 13px;
              color: #333;
            }
            .text-right {
              text-align: right;
            }
            .totals {
              margin-left: auto;
              width: 400px;
              margin-top: 30px;
            }
            .totals-row {
              display: flex;
              justify-content: space-between;
              padding: 10px 0;
              font-size: 13px;
            }
            .totals-row.total {
              font-weight: bold;
              font-size: 15px;
              border-top: 2px solid #333;
              padding-top: 12px;
              margin-top: 5px;
            }
            .qr-section {
              background: #f0f8ff;
              padding: 20px;
              border-radius: 8px;
              border: 2px solid #93c5fd;
              margin-top: 30px;
              margin-bottom: 30px;
              text-align: center;
            }
            .qr-section h3 {
              margin: 0 0 15px 0;
              color: #1e3a8a;
              font-weight: bold;
            }
            .qr-section img {
              max-width: 200px;
              height: auto;
              border: 4px solid white;
              box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            }
            .qr-section p {
              margin: 10px 0 0 0;
              font-size: 12px;
              color: #666;
            }
            .notes {
              margin-top: 30px;
              padding-top: 20px;
              border-top: 2px solid #ddd;
            }
            .notes h4 {
              font-weight: bold;
              color: #555;
              margin-bottom: 10px;
            }
            .notes p {
              font-size: 12px;
              color: #666;
              white-space: pre-wrap;
            }
            .footer {
              margin-top: 30px;
              padding-top: 20px;
              border-top: 2px solid #ddd;
              text-align: center;
              font-size: 12px;
              color: #999;
            }
            @media print {
              @page {
                margin: 0;
                size: A4;
              }
              body {
                margin: 0;
                padding: 0;
              }
              .container {
                padding: 20px;
              }
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <div class="header-left">
                <h1>INVOICE</h1>
              </div>
              <div class="header-right">
                <p class="invoice-number">${invoice.invoiceNumber}</p>
                <p>Issue Date: ${new Date(invoice.issueDate).toLocaleDateString('en-IN')}</p>
                <p>Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}</p>
              </div>
            </div>

            <div class="bill-to">
              <div>
                <h3>BILL TO</h3>
                <p style="font-weight: bold;">${invoice.clientName || "Client"}</p>
                <p>Project: ${invoice.projectName || "N/A"}</p>
              </div>
              <div>
                <h3>PAYMENT METHOD</h3>
                <p style="font-weight: bold; color: #6366f1;">${invoice.paymentMethod || "Not specified"}</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th class="text-right">Qty</th>
                  <th class="text-right">Rate</th>
                  <th class="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${invoice.items.map((item: any) => `
                  <tr>
                    <td>${item.description || ''}</td>
                    <td class="text-right">${item.quantity || 0}</td>
                    <td class="text-right">₹${(item.rate || 0).toFixed(2)}</td>
                    <td class="text-right">₹${((item.quantity || 0) * (item.rate || 0)).toFixed(2)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="totals">
              <div class="totals-row"><span>Subtotal:</span><span>₹${(invoice.subtotal || 0).toFixed(2)}</span></div>
              <div class="totals-row"><span>Tax (18%):</span><span>₹${(invoice.tax || 0).toFixed(2)}</span></div>
              <div class="totals-row total"><span>TOTAL:</span><span>₹${(invoice.total || 0).toFixed(2)}</span></div>
            </div>

            ${invoice.paymentMethod === "UPI" && qrCodeDataUrl ? `
              <div class="qr-section">
                <h3>SCAN TO PAY VIA UPI</h3>
                <img src="${qrCodeDataUrl}" alt="UPI QR Code" />
                <p>Scan this QR code with any UPI app to send payment</p>
              </div>
            ` : ''}

            ${invoice.notes ? `
              <div class="notes">
                <h4>Notes</h4>
                <p>${invoice.notes}</p>
              </div>
            ` : ''}

            <div class="footer">
              <p>Thank you for your business!</p>
              <p>Please make payment by the due date</p>
            </div>
          </div>
        </body>
        </html>
      `

      // Open in new window for printing/PDF saving
      const printWindow = window.open('', '', 'width=900,height=700')
      if (printWindow) {
        printWindow.document.write(htmlContent)
        printWindow.document.close()
        
        // Focus and print
        printWindow.focus()
        
        // Wait a bit for content to render, then trigger print
        setTimeout(() => {
          try {
            printWindow.print()
          } catch (e) {
            console.error("Print error:", e)
          }
        }, 500)
      } else {
        console.error("Could not open print dialog")
      }
    } catch (error) {
      console.error("Error downloading PDF:", error)
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Invoice Preview */}
      <div className="bg-white p-12 max-w-4xl mx-auto border-2 border-gray-200 rounded">
        {/* Header with Logo */}
        <div className="flex justify-between items-start mb-8 pb-8 border-b-2 border-gray-200">
          <div className="flex-1">
            <img
              src="/logo.svg"
              alt="Company Logo"
              className="h-16 object-contain"
              crossOrigin="anonymous"
            />
            <h1 className="text-3xl font-bold text-indigo-600 mt-2">INVOICE</h1>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold">Invoice #{invoice.invoiceNumber}</p>
            <p className="text-sm text-gray-600">Issue Date: {new Date(invoice.issueDate).toLocaleDateString()}</p>
            <p className="text-sm text-gray-600">Due Date: {new Date(invoice.dueDate).toLocaleDateString()}</p>
          </div>
        </div>

        {/* Bill To Section */}
        <div className="grid grid-cols-2 gap-8 mb-8">
          <div>
            <h3 className="font-semibold text-gray-700 mb-2">BILL TO</h3>
            <p className="font-semibold">{invoice.clientName || "Client"}</p>
            <p className="text-sm text-gray-600">Project: {invoice.projectName || "N/A"}</p>
          </div>
          <div className="text-right">
            <h3 className="font-semibold text-gray-700 mb-2">PAYMENT METHOD</h3>
            <p className="font-semibold text-indigo-600">{invoice.paymentMethod || "Not specified"}</p>
            {invoice.paymentMethod === "UPI" && effectiveUpi && (
              <p className="text-sm text-gray-600 mt-1">{effectiveUpi}</p>
            )}
          </div>
        </div>

        {/* Items Table */}
        <table className="w-full mb-8 border-collapse">
          <thead>
            <tr className="bg-gray-100 border-b-2 border-gray-400">
              <th className="text-left p-3 font-semibold">Description</th>
              <th className="text-center p-3 font-semibold w-24">Qty</th>
              <th className="text-right p-3 font-semibold w-32">Rate</th>
              <th className="text-right p-3 font-semibold w-32">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item: any, index: number) => (
              <tr key={index} className="border-b border-gray-200">
                <td className="p-3">{item.description}</td>
                <td className="text-center p-3">{item.quantity}</td>
                <td className="text-right p-3">₹{item.rate.toFixed(2)}</td>
                <td className="text-right p-3">₹{(item.quantity * item.rate).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals and QR Code */}
        <div className="grid grid-cols-2 gap-8 mb-8">
          <div />
          <div className="space-y-3">
            <div className="flex justify-between border-t pt-3">
              <span className="font-semibold">Subtotal:</span>
              <span>₹{invoice.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold">Tax (18%):</span>
              <span>₹{invoice.tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between bg-indigo-100 p-3 rounded font-bold text-lg border-2 border-indigo-400">
              <span>TOTAL:</span>
              <span className="text-indigo-600">₹{invoice.total.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* UPI QR Code Section */}
        {invoice.paymentMethod === "UPI" && qrCodeDataUrl && (
          <div className="bg-blue-50 p-6 rounded-lg border-2 border-blue-200 mb-8">
            <h3 className="font-semibold text-center text-blue-900 mb-4">SCAN TO PAY VIA UPI</h3>
            <div className="flex justify-center">
              <img src={qrCodeDataUrl} alt="UPI QR Code" className="w-48 h-48 border-4 border-white shadow-lg" />
            </div>
            <p className="text-center text-sm text-gray-600 mt-4">
              Scan this QR code with any UPI app to send payment
            </p>
            {effectiveUpi && (
              <p className="text-center text-xs text-gray-500 mt-2">
                UPI: {effectiveUpi}
              </p>
            )}
          </div>
        )}

        {/* Notes Section */}
        {invoice.notes && (
          <div className="border-t-2 pt-4 mt-6">
            <h4 className="font-semibold text-gray-700 mb-2">Notes</h4>
            <p className="text-sm text-gray-600 whitespace-pre-wrap">{invoice.notes}</p>
          </div>
        )}

        {/* Footer */}
        <div className="border-t-2 pt-6 mt-8 text-center text-xs text-gray-500">
          <p>Thank you for your business!</p>
          <p>Please make payment by the due date</p>
        </div>
      </div>

      {/* Download Button */}
      <div className="flex justify-center gap-4">
        <Button
          onClick={downloadPDF}
          disabled={isGenerating}
          className="bg-indigo-600 hover:bg-indigo-700"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Generating PDF...
            </>
          ) : (
            "Download as PDF"
          )}
        </Button>
      </div>
    </div>
  )
}
