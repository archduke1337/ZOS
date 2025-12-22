import type { Quote, QuoteService } from "@/lib/appwrite/types"
import type { Client } from "@/lib/appwrite/types"

interface QuoteWithClient extends Quote {
  clientData?: Client
}

export async function generateQuotePDF(
  quote: QuoteWithClient,
  clientData?: Client,
  agencyData?: { name: string; email: string }
) {
  try {
    const client = clientData || quote.clientData
    const services = quote.services as QuoteService[]
    const agencyName = agencyData?.name || "Zocav Agency"
    const agencyEmail = agencyData?.email || "contact@zocav.com"

    // Create HTML content for the quote
    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Quote ${quote.$id.substring(0, 8)}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 0; padding: 20px; }
        .container { max-width: 800px; margin: 0 auto; }
        .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 20px; margin-bottom: 30px; }
        .header h1 { margin: 0; color: #333; font-size: 32px; }
        .header p { margin: 5px 0; color: #666; }
        .details { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 30px; }
        .detail-section h3 { margin-top: 0; color: #333; }
        .detail-section p { margin: 5px 0; color: #666; }
        .meta-info { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; border-top: 1px solid #ddd; padding-top: 20px; margin-bottom: 30px; }
        .meta-info p { margin: 5px 0; color: #666; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
        th { text-align: left; padding: 10px; color: #333; border-bottom: 2px solid #333; background: #f5f5f5; }
        td { padding: 10px; border-bottom: 1px solid #ddd; }
        .total { display: flex; justify-content: flex-end; margin-bottom: 30px; }
        .total-box { text-align: right; padding: 20px; background-color: #f5f5f5; border-radius: 5px; width: 300px; }
        .total-amount { display: flex; justify-content: space-between; font-size: 18px; font-weight: bold; color: #007bff; }
        .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; color: #666; font-size: 12px; }
        .footer p { margin: 5px 0; }
        .footer-center { text-align: center; }
        @media print { body { margin: 0; padding: 0; } }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div style="margin-bottom: 20px;">
            <img src="/logo.svg" alt="Logo" style="max-height: 60px; margin: 0 auto; display: block;">
          </div>
          <h1>QUOTE</h1>
          <p>Quote ID: ${quote.$id.substring(0, 8)}</p>
        </div>

        <div class="details">
          <div class="detail-section">
            <h3>From:</h3>
            <p><strong>${agencyName}</strong></p>
            <p>${agencyEmail}</p>
          </div>
          <div class="detail-section">
            <h3>Bill To:</h3>
            <p><strong>${client?.name || "Client Name"}</strong></p>
            <p>${client?.email || ""}</p>
            <p>${client?.phone || ""}</p>
          </div>
        </div>

        <div class="meta-info">
          <div>
            <p><strong>Date:</strong> ${new Date(quote.$createdAt).toLocaleDateString()}</p>
            <p><strong>Status:</strong> ${quote.status.toUpperCase()}</p>
          </div>
          <div>
            <p><strong>Expires:</strong> ${new Date(quote.expiresAt).toLocaleDateString()}</p>
            <p><strong>Created by:</strong> ${quote.createdBy}</p>
          </div>
        </div>

        <h3>Services</h3>
        <table>
          <thead>
            <tr>
              <th>Service</th>
              <th style="text-align: right;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${services
              .map(
                (service) => `
              <tr>
                <td>${service.name}</td>
                <td style="text-align: right;">₹${service.price.toLocaleString("en-IN")}</td>
              </tr>
            `,
              )
              .join("")}
          </tbody>
        </table>

        <div class="total">
          <div class="total-box">
            <div class="total-amount">
              <span>Total:</span>
              <span>₹${quote.total.toLocaleString("en-IN")}</span>
            </div>
          </div>
        </div>

        <div class="footer">
          <p>This quote is valid for 30 days from the date of creation. Please contact us if you have any questions.</p>
          <p class="footer-center">Thank you for your business!</p>
        </div>
      </div>
      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
    `

    // Create a blob from the HTML
    const blob = new Blob([htmlContent], { type: "text/html" })

    // Create download link
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `quote-${quote.$id.substring(0, 8)}.html`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error("Error generating PDF:", error)
    throw error
  }
}
