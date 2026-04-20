import { createClient } from '@/lib/supabase/server'
import { NextRequest } from 'next/server'
import { z } from 'zod'

const schema = z.object({
  account_sid: z.string().optional(),
  auth_token: z.string().optional(),
  whatsapp_from: z.string().optional(),
})

export async function PUT(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: business } = await supabase
    .from('businesses')
    .select('id')
    .eq('owner_user_id', user.id)
    .single()

  if (!business) return Response.json({ error: 'Business not found' }, { status: 404 })

  const body = await req.json()
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const { account_sid, auth_token, whatsapp_from } = parsed.data

  if (account_sid?.trim()) {
    await supabase.rpc('vault_upsert_secret', {
      key: `twilio_sid_${business.id}`,
      secret: account_sid.trim(),
    })
  }

  if (auth_token?.trim()) {
    await supabase.rpc('vault_upsert_secret', {
      key: `twilio_token_${business.id}`,
      secret: auth_token.trim(),
    })
  }

  if (whatsapp_from?.trim()) {
    await supabase.rpc('vault_upsert_secret', {
      key: `twilio_from_${business.id}`,
      secret: whatsapp_from.trim(),
    })
  }

  return Response.json({ ok: true })
}
