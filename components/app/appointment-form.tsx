'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { normalizePhone, isValidE164 } from '@/lib/utils/phone'
import type { Appointment } from '@/lib/supabase/types'

interface Props {
  businessId: string
  timezone: string
  initial?: Appointment
  onDone?: () => void
}

export function AppointmentForm({ businessId, timezone, initial, onDone }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    customer_name: initial?.customer_name ?? '',
    customer_phone: initial?.customer_phone ?? '',
    appointment_at: initial
      ? new Date(initial.appointment_at).toISOString().slice(0, 16)
      : '',
    service: initial?.service ?? '',
    status: (initial?.status ?? 'scheduled') as string,
  })

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const phone = normalizePhone(form.customer_phone)
    if (!isValidE164(phone)) {
      toast.error('Invalid phone number. Use E.164 format or local Lebanese number.')
      return
    }

    setLoading(true)
    const method = initial ? 'PUT' : 'POST'
    const url = initial
      ? `/api/appointments/${initial.id}`
      : '/api/appointments'

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        customer_phone: phone,
        business_id: businessId,
        timezone,
      }),
    })

    setLoading(false)

    if (!res.ok) {
      const data = await res.json()
      toast.error(data.error ?? 'Something went wrong')
      return
    }

    toast.success(initial ? 'Appointment updated' : 'Appointment created')
    router.refresh()
    onDone?.()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <Label>Customer name</Label>
        <Input
          value={form.customer_name}
          onChange={e => set('customer_name', e.target.value)}
          required
        />
      </div>

      <div className="space-y-1">
        <Label>Phone (WhatsApp)</Label>
        <Input
          value={form.customer_phone}
          onChange={e => set('customer_phone', e.target.value)}
          placeholder="+961 70 123 456"
          required
        />
      </div>

      <div className="space-y-1">
        <Label>Appointment date & time</Label>
        <Input
          type="datetime-local"
          value={form.appointment_at}
          onChange={e => set('appointment_at', e.target.value)}
          required
        />
        <p className="text-xs text-gray-500">Times are in your business timezone ({timezone})</p>
      </div>

      <div className="space-y-1">
        <Label>Service (optional)</Label>
        <Input
          value={form.service}
          onChange={e => set('service', e.target.value)}
          placeholder="e.g. Dental Cleaning"
        />
      </div>

      {initial && (
        <div className="space-y-1">
          <Label>Status</Label>
          <select
            value={form.status}
            onChange={e => set('status', e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
          >
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}

      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? 'Saving…' : initial ? 'Update appointment' : 'Create appointment'}
      </Button>
    </form>
  )
}
