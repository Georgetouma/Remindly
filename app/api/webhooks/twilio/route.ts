import { createServiceClient } from '@/lib/supabase/server'
import { NextRequest } from 'next/server'

// Twilio sends status callbacks as application/x-www-form-urlencoded
export async function POST(req: NextRequest) {
  const text = await req.text()
  const params = new URLSearchParams(text)

  const messageSid = params.get('MessageSid')
  const messageStatus = params.get('MessageStatus')

  if (!messageSid || !messageStatus) {
    return new Response('Missing fields', { status: 400 })
  }

  // Map Twilio statuses to our statuses
  const status = (['sent', 'delivered', 'read', 'failed', 'undelivered'].includes(messageStatus))
    ? messageStatus
    : 'sent'

  const supabase = await createServiceClient()

  // Find the log entry by twilio_sid and update it
  const { data: log } = await supabase
    .from('reminder_logs')
    .select('id, reminder_id')
    .eq('twilio_sid', messageSid)
    .single()

  if (log) {
    await supabase
      .from('reminder_logs')
      .update({ status })
      .eq('id', log.id)

    // If delivered/read, mark the reminder delivered (optional extra status)
    if (status === 'delivered' || status === 'read') {
      await supabase
        .from('reminders')
        .update({ status: 'sent' })
        .eq('id', log.reminder_id)
    }
  }

  // Twilio expects a 200 with empty TwiML or plain text
  return new Response('', { status: 200 })
}
