import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// @ts-ignore — Twilio ESM shim for Deno
import twilio from 'https://esm.sh/twilio@5'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

interface BusinessWithCredentials {
  id: string
  name: string
  timezone: string
  message_template: string
  twilio_account_sid: string | null
  twilio_auth_token: string | null
  twilio_whatsapp_from: string | null
}

interface DueReminder {
  id: string
  appointment_id: string
  business_id: string
  type: '24h' | '2h'
  appointments: {
    customer_name: string
    customer_phone: string
    appointment_at: string
    service: string | null
  }
}

Deno.serve(async (_req: Request) => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

  const now = new Date()
  const windowEnd = new Date(now.getTime() + 5 * 60 * 1000) // +5 min window

  // Fetch due pending reminders with appointment + business data
  const { data: dueReminders, error: fetchError } = await supabase
    .from('reminders')
    .select(`
      id,
      appointment_id,
      business_id,
      type,
      appointments (
        customer_name,
        customer_phone,
        appointment_at,
        service
      )
    `)
    .eq('status', 'pending')
    .lte('scheduled_for', windowEnd.toISOString())
    .gt('scheduled_for', new Date(now.getTime() - 5 * 60 * 1000).toISOString())

  if (fetchError) {
    console.error('Failed to fetch reminders', fetchError)
    return new Response(JSON.stringify({ error: fetchError.message }), { status: 500 })
  }

  if (!dueReminders || dueReminders.length === 0) {
    return new Response(JSON.stringify({ sent: 0 }), { status: 200 })
  }

  // Group by business to batch-fetch credentials
  const businessIds = [...new Set(dueReminders.map((r: DueReminder) => r.business_id))]

  const { data: businesses } = await supabase
    .from('businesses')
    .select('id, name, timezone, message_template')
    .in('id', businessIds)

  // Fetch Twilio credentials from Vault
  const bizMap: Record<string, BusinessWithCredentials> = {}
  for (const biz of (businesses ?? [])) {
    // Retrieve secrets stored under key pattern: `twilio_{business_id}_{field}`
    const [sidResult, tokenResult, fromResult] = await Promise.all([
      supabase.rpc('vault_get_secret', { key: `twilio_sid_${biz.id}` }),
      supabase.rpc('vault_get_secret', { key: `twilio_token_${biz.id}` }),
      supabase.rpc('vault_get_secret', { key: `twilio_from_${biz.id}` }),
    ])

    bizMap[biz.id] = {
      ...biz,
      twilio_account_sid: sidResult.data ?? null,
      twilio_auth_token: tokenResult.data ?? null,
      twilio_whatsapp_from: fromResult.data ?? Deno.env.get('TWILIO_WHATSAPP_FROM') ?? null,
    }
  }

  let sent = 0
  let failed = 0

  for (const reminder of (dueReminders as DueReminder[])) {
    const biz = bizMap[reminder.business_id]
    if (!biz) continue

    const accountSid = biz.twilio_account_sid ?? Deno.env.get('TWILIO_ACCOUNT_SID')
    const authToken = biz.twilio_auth_token ?? Deno.env.get('TWILIO_AUTH_TOKEN')
    const from = biz.twilio_whatsapp_from ?? Deno.env.get('TWILIO_WHATSAPP_FROM')

    if (!accountSid || !authToken || !from) {
      await logFailure(supabase, reminder.id, null, 'Missing Twilio credentials')
      failed++
      continue
    }

    const appt = reminder.appointments
    const apptDate = new Date(appt.appointment_at)
    const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: biz.timezone, month: 'long', day: 'numeric', year: 'numeric' })
    const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: biz.timezone, hour: 'numeric', minute: '2-digit' })

    const body = biz.message_template
      .replace('{name}', appt.customer_name)
      .replace('{service}', appt.service ?? 'appointment')
      .replace('{business_name}', biz.name)
      .replace('{date}', dateStr)
      .replace('{time}', timeStr)

    try {
      const client = twilio(accountSid, authToken)
      const message = await client.messages.create({
        from: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
        to: appt.customer_phone.startsWith('whatsapp:')
          ? appt.customer_phone
          : `whatsapp:${appt.customer_phone}`,
        body,
      })

      // Mark reminder as sent
      await supabase
        .from('reminders')
        .update({ status: 'sent', sent_at: new Date().toISOString() })
        .eq('id', reminder.id)

      // Log success
      await supabase.from('reminder_logs').insert({
        reminder_id: reminder.id,
        twilio_sid: message.sid,
        status: 'sent',
      })

      sent++
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err)
      await logFailure(supabase, reminder.id, null, errMsg)
      failed++
    }
  }

  return new Response(JSON.stringify({ sent, failed }), { status: 200 })
})

async function logFailure(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  reminderId: string,
  twilioSid: string | null,
  errorMessage: string
) {
  await supabase
    .from('reminders')
    .update({ status: 'failed' })
    .eq('id', reminderId)

  await supabase.from('reminder_logs').insert({
    reminder_id: reminderId,
    twilio_sid: twilioSid,
    status: 'failed',
    error_message: errorMessage,
  })
}
