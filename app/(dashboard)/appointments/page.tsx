import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { AppointmentsClient } from './appointments-client'

export default async function AppointmentsPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: business } = await supabase
    .from('businesses')
    .select('id, timezone')
    .eq('owner_user_id', user.id)
    .single()

  if (!business) redirect('/login')

  const { data: appointments } = await supabase
    .from('appointments')
    .select('*')
    .eq('business_id', business.id)
    .order('appointment_at', { ascending: true })

  return (
    <AppointmentsClient
      appointments={appointments ?? []}
      businessId={business.id}
      timezone={business.timezone}
    />
  )
}
