'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { normalizePhone, isValidE164 } from '@/lib/utils/phone'
import { fromZonedTime } from 'date-fns-tz'

interface Props {
  businessId: string
  timezone: string
  onDone?: () => void
}

interface CsvRow {
  customer_name: string
  customer_phone: string
  appointment_at: string
  service: string
}

export function CsvImport({ businessId, timezone, onDone }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const text = await file.text()
    const lines = text.trim().split('\n')
    if (lines.length < 2) {
      toast.error('CSV must have a header row and at least one data row')
      return
    }

    const header = lines[0].split(',').map(h => h.trim().toLowerCase())
    const nameIdx = header.indexOf('name')
    const phoneIdx = header.indexOf('phone')
    const dateIdx = header.indexOf('datetime')
    const serviceIdx = header.indexOf('service')

    if (nameIdx === -1 || phoneIdx === -1 || dateIdx === -1) {
      toast.error('CSV must have columns: name, phone, datetime (and optionally service)')
      return
    }

    const rows: CsvRow[] = []
    const errors: string[] = []

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''))
      const phone = normalizePhone(cols[phoneIdx] ?? '')
      if (!isValidE164(phone)) {
        errors.push(`Row ${i + 1}: invalid phone "${cols[phoneIdx]}"`)
        continue
      }

      let appointmentAt: string
      try {
        const utc = fromZonedTime(cols[dateIdx], timezone)
        appointmentAt = utc.toISOString()
      } catch {
        errors.push(`Row ${i + 1}: invalid datetime "${cols[dateIdx]}"`)
        continue
      }

      rows.push({
        customer_name: cols[nameIdx] ?? '',
        customer_phone: phone,
        appointment_at: appointmentAt,
        service: serviceIdx !== -1 ? (cols[serviceIdx] ?? '') : '',
      })
    }

    if (errors.length) {
      toast.warning(`Skipped ${errors.length} row(s): ${errors.slice(0, 2).join('; ')}`)
    }

    if (!rows.length) {
      toast.error('No valid rows to import')
      return
    }

    setLoading(true)
    const res = await fetch('/api/appointments/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appointments: rows, business_id: businessId }),
    })
    setLoading(false)

    if (!res.ok) {
      const data = await res.json()
      toast.error(data.error ?? 'Import failed')
      return
    }

    toast.success(`Imported ${rows.length} appointment(s)`)
    router.refresh()
    onDone?.()
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={handleFile}
      />
      <Button
        variant="outline"
        onClick={() => inputRef.current?.click()}
        disabled={loading}
      >
        <Upload className="h-4 w-4 mr-2" />
        {loading ? 'Importing…' : 'Import CSV'}
      </Button>
      <p className="text-xs text-gray-500 mt-1">
        Columns: name, phone, datetime (YYYY-MM-DD HH:mm), service
      </p>
    </div>
  )
}
