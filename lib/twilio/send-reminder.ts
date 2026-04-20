import { getTwilioClient } from './client'
import { formatDateOnly, formatTimeOnly } from '@/lib/utils/date'

interface ReminderParams {
  to: string
  customerName: string
  service: string | null
  businessName: string
  appointmentAt: string
  timezone: string
  messageTemplate: string
  twilioAccountSid: string
  twilioAuthToken: string
  twilioFrom: string
}

export async function sendWhatsAppReminder(params: ReminderParams): Promise<string> {
  const {
    to,
    customerName,
    service,
    businessName,
    appointmentAt,
    timezone,
    messageTemplate,
    twilioAccountSid,
    twilioAuthToken,
    twilioFrom,
  } = params

  const date = formatDateOnly(appointmentAt, timezone)
  const time = formatTimeOnly(appointmentAt, timezone)

  const body = messageTemplate
    .replace('{name}', customerName)
    .replace('{service}', service || 'appointment')
    .replace('{business_name}', businessName)
    .replace('{date}', date)
    .replace('{time}', time)

  const client = getTwilioClient(twilioAccountSid, twilioAuthToken)

  const message = await client.messages.create({
    from: twilioFrom.startsWith('whatsapp:') ? twilioFrom : `whatsapp:${twilioFrom}`,
    to: to.startsWith('whatsapp:') ? to : `whatsapp:${to}`,
    body,
  })

  return message.sid
}
