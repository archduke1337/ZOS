/**
 * UPI QR Code Generator
 * Generates functional UPI payment QR codes that can receive payments
 */

export interface UPIQRConfig {
  upiId: string
  payeeName?: string
  amount?: number
  transactionRef?: string
  note?: string
}

/**
 * Generates a UPI string that can be converted to QR code
 * Format: upi://pay?pa=upiid@bank&pn=name&am=amount&tr=ref&tn=note
 */
export function generateUPIString(config: UPIQRConfig): string {
  const params = new URLSearchParams()
  params.set("pa", config.upiId) // UPI ID (required)
  
  if (config.payeeName) {
    params.set("pn", encodeURIComponent(config.payeeName))
  }
  if (config.amount) {
    params.set("am", config.amount.toString())
  }
  if (config.transactionRef) {
    params.set("tr", config.transactionRef)
  }
  if (config.note) {
    params.set("tn", encodeURIComponent(config.note))
  }

  return `upi://pay?${params.toString()}`
}

/**
 * Generates UPI QR code as data URL using QR code library
 * Falls back to direct UPI link if library not available
 */
export async function generateUPIQRCode(config: UPIQRConfig): Promise<string> {
  const upiString = generateUPIString(config)

  try {
    // Dynamically import QR library
    const qrcode = await import("qrcode")
    const dataUrl = await qrcode.toDataURL(upiString, {
      errorCorrectionLevel: "H",
      type: "image/png",
      width: 300,
      margin: 1,
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    })
    return dataUrl
  } catch (error) {
    console.warn("QR code generation failed, using fallback:", error)
    // Return a placeholder or direct UPI link
    return upiString
  }
}

/**
 * Validates UPI ID format
 * Valid formats: username@bankcode or mobile@bankcode
 */
export function isValidUPIId(upiId: string): boolean {
  const upiPattern = /^[a-zA-Z0-9._-]+@[a-zA-Z]{3,}$/
  return upiPattern.test(upiId)
}
