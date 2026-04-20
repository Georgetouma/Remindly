import { createClient } from '@/lib/supabase/server'
import { NextRequest } from 'next/server'
import { z } from 'zod'

const schema = z.object({
  business_id: z.string().uuid(),
  appointments: z.array(z.object({
    customer_name: z.string().min(1),
    customer_phone: z.string().min(1),
    appointment_at: z.string(),
    service: z.string().optional(),
  })).min(1),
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

  const { business_id, appointments } = parsed.data

  const { data: biz } = await supabase
    .from('businesses')
    .select('id')
    .eq('id', business_id)
    .eq('owner_user_id', user.id)
    .single()

  if (!biz) return Response.json({ error: 'Forbidden' }, { status: 403 })

  const rows = appointments.map(a => ({
    business_id,
    customer_name: a.customer_name,
    customer_phone: a.customer_phone,
    appointment_at: a.appointment_at,
    service: a.service || null,
    status: 'scheduled' as const,
  }))

  const { data, error } = await supabase
    .from('appointments')
    .insert(rows)
    .select()

  if (error) return Response.json({ error: error.message }, { status: 500 })

  return Response.json({ count: data.length }, { status: 201 })
}
