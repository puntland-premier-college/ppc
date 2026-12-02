'use client'

import { Printer } from 'lucide-react'

export function PrintCertificateButton() {
  return (
    <button type="button" className="button certificate-print-button" onClick={() => window.print()}>
      <Printer aria-hidden="true" /> Print certificate
    </button>
  )
}
