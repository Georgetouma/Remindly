import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Calendar, CheckCircle, MessageCircle, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatForDisplay } from '@/lib/utils/date'

export default async function DashboardPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: business } = await supabase
    .from('businesses')
    .select('*')
    .eq('owner_user_id', user.id)
    .single()

  if (!business) redirect('/login')

  const now = new Date()
  const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    { count: upcomingCount },
    { count: sentThisMonth },
    { count: deliveredThisMonth },
    { data: recentLogs },
  ] = await Promise.all([
    supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business.id)
      .eq('status', 'scheduled')
      .gte('appointment_at', now.toISOString())
      .lte('appointment_at', in7Days.toISOString()),

    supabase
      .from('reminders')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business.id)
      .eq('status', 'sent')
      .gte('sent_at', startOfMonth.toISOString()),

    supabase
      .from('reminder_logs')
      .select('id', { count: 'exact', head: true })
      .in(
        'reminder_id',
        (
          await supabase
            .from('reminders')
            .select('id')
            .eq('business_id', business.id)
        ).data?.map((r: { id: string }) => r.id) ?? []
      )
      .in('status', ['delivered', 'read'])
      .gte('created_at', startOfMonth.toISOString()),

    supabase
      .from('reminder_logs')
      .select(`
        id,
        twilio_sid,
        status,
        created_at,
        reminders (
          type,
          appointments (
            customer_name,
            customer_phone,
            appointment_at,
            service
          )
        )
      `)
      .in(
        'reminder_id',
        (
          await supabase
            .from('reminders')
            .select('id')
            .eq('business_id', business.id)
        ).data?.map((r: { id: string }) => r.id) ?? []
      )
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const deliveryRate =
    sentThisMonth && sentThisMonth > 0
      ? Math.round(((deliveredThisMonth ?? 0) / sentThisMonth) * 100)
      : null

  const stats = [
    {
      label: 'Upcoming (7 days)',
      value: upcomingCount ?? 0,
      icon: Calendar,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      label: 'Reminders sent (month)',
      value: sentThisMonth ?? 0,
      icon: MessageCircle,
      color: 'text-green-600',
      bg: 'bg-green-50',
    },
    {
      label: 'Delivery rate (month)',
      value: deliveryRate !== null ? `${deliveryRate}%` : '—',
      icon: TrendingUp,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
    },
    {
      label: 'Delivered (month)',
      value: deliveredThisMonth ?? 0,
      icon: CheckCircle,
      color: 'text-emerald-600',
      bg: 'bg-emerald-50',
    },
  ]

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">Welcome back</h1>
        <p className="text-gray-500 text-sm mt-1">{business.name}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map(stat => (
          <Card key={stat.label}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{stat.label}</p>
                  <p className="text-3xl font-bold mt-1">{stat.value}</p>
                </div>
                <div className={`${stat.bg} p-3 rounded-full`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent>
          {!recentLogs || recentLogs.length === 0 ? (
            <p className="text-sm text-gray-500 py-4 text-center">
              No reminders sent yet. Add appointments to get started.
            </p>
          ) : (
            <div className="space-y-3">
              {recentLogs.map((log: any) => {
                const reminder = log.reminders
                const appt = reminder?.appointments
                return (
                  <div key={log.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                      <p className="text-sm font-medium">{appt?.customer_name ?? 'Unknown'}</p>
                      <p className="text-xs text-gray-500">
                        {reminder?.type === '24h' ? '24h reminder' : '2h reminder'}
                        {appt?.service ? ` · ${appt.service}` : ''}
                        {appt?.appointment_at
                          ? ` · ${formatForDisplay(appt.appointment_at, business.timezone)}`
                          : ''}
                      </p>
                    </div>
                    <StatusBadge status={log.status} />
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    sent: 'bg-blue-100 text-blue-800',
    delivered: 'bg-green-100 text-green-800',
    read: 'bg-emerald-100 text-emerald-800',
    failed: 'bg-red-100 text-red-800',
    undelivered: 'bg-orange-100 text-orange-800',
  }
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${map[status] ?? 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  )
}
