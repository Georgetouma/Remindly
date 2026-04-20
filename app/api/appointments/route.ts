import { createClient } from '@/lib/supabase/server'
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { fromZonedTime } from 'date-fns-tz'

const schema = z.object({
  business_id: z.string().uuid(),
  customer_name: z.string().min(1),
  customer_phone: z.string().min(1),
  appointment_at: z.string().min(1),
  service: z.string().optional(),
  timezone: z.string(),
})

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const { business_id, customer_name, customer_phone, appointment_at, service, timezone } = parsed.data

  // Verify ownership
  const { data: biz } = await supabase
    .from('businesses')
    .select('id')
    .eq('id', business_id)
    .eq('owner_user_id', user.id)
    .single()

  if (!biz) return Response.json({ error: 'Forbidden' }, { status: 403 })

  // appointment_at comes from datetime-local (local time in business tz), convert to UTC
  const utc = fromZonedTime(appointment_at, timezone)

  const { data, error } = await supabase
    .from('appointments')
    .insert({
      business_id,
      customer_name,
      customer_phone,
      appointment_at: utc.toISOString(),
      service: service || null,
      status: 'scheduled',
    })
    .select()
    .single()

  if (error) return Response.json({ error: error.message }, { status: 500 })

  return Response.json(data, { status: 201 })
}
