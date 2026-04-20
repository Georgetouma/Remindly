'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import type { Business } from '@/lib/supabase/types'

const TIMEZONES = [
  'Asia/Beirut',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
]

const TEMPLATE_VARIABLES = ['{name}', '{service}', '{business_name}', '{date}', '{time}']

interface Props {
  business: Business
}

export function SettingsClient({ business }: Props) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [savingTwilio, setSavingTwilio] = useState(false)

  const [form, setForm] = useState({
    name: business.name,
    timezone: business.timezone,
    message_template: business.message_template,
  })

  const [twilio, setTwilio] = useState({
    account_sid: '',
    auth_token: '',
    whatsapp_from: '',
  })

  function setField(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)

    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })

    setSaving(false)

    if (!res.ok) {
      const data = await res.json()
      toast.error(data.error ?? 'Failed to save settings')
      return
    }

    toast.success('Settings saved')
    router.refresh()
  }

  async function handleTwilioSave(e: React.FormEvent) {
    e.preventDefault()
    setSavingTwilio(true)

    const res = await fetch('/api/settings/twilio', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(twilio),
    })

    setSavingTwilio(false)

    if (!res.ok) {
      const data = await res.json()
      toast.error(data.error ?? 'Failed to save Twilio credentials')
      return
    }

    toast.success('Twilio credentials saved securely')
    setTwilio({ account_sid: '', auth_token: '', whatsapp_from: '' })
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Business profile</CardTitle>
          <CardDescription>
            These details appear in your reminder messages.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1">
              <Label>Business name</Label>
              <Input
                value={form.name}
                onChange={e => setField('name', e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label>Timezone</Label>
              <select
                value={form.timezone}
                onChange={e => setField('timezone', e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {TIMEZONES.map(tz => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>Message template</Label>
              <Textarea
                value={form.message_template}
                onChange={e => setField('message_template', e.target.value)}
                rows={4}
                required
              />
              <p className="text-xs text-gray-500">
                Available variables:{' '}
                {TEMPLATE_VARIABLES.map(v => (
                  <code key={v} className="bg-gray-100 px-1 rounded mr-1">{v}</code>
                ))}
              </p>
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Twilio credentials</CardTitle>
          <CardDescription>
            Stored encrypted in Supabase Vault. Leave fields blank to keep existing values.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleTwilioSave} className="space-y-4">
            <div className="space-y-1">
              <Label>Account SID</Label>
              <Input
                type="password"
                value={twilio.account_sid}
                onChange={e => setTwilio(t => ({ ...t, account_sid: e.target.value }))}
                placeholder="AC••••••••••••••••"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <Label>Auth token</Label>
              <Input
                type="password"
                value={twilio.auth_token}
                onChange={e => setTwilio(t => ({ ...t, auth_token: e.target.value }))}
                placeholder="••••••••••••••••"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <Label>WhatsApp From number</Label>
              <Input
                value={twilio.whatsapp_from}
                onChange={e => setTwilio(t => ({ ...t, whatsapp_from: e.target.value }))}
                placeholder="whatsapp:+14155238886"
              />
            </div>
            <Button type="submit" variant="outline" disabled={savingTwilio}>
              {savingTwilio ? 'Saving…' : 'Update credentials'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
