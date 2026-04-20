export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled'
export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled'
export type ReminderType = '24h' | '2h'
export type ReminderStatus = 'pending' | 'sent' | 'failed'

export interface Business {
  id: string
  owner_user_id: string
  name: string
  timezone: string
  message_template: string
  subscription_status: SubscriptionStatus
  created_at: string
}

export interface Appointment {
  id: string
  business_id: string
  customer_name: string
  customer_phone: string
  appointment_at: string
  service: string | null
  status: AppointmentStatus
  created_at: string
}

export interface Reminder {
  id: string
  appointment_id: string
  business_id: string
  scheduled_for: string
  type: ReminderType
  status: ReminderStatus
  sent_at: string | null
}

export interface ReminderLog {
  id: string
  reminder_id: string
  twilio_sid: string | null
  status: string
  error_message: string | null
  created_at: string
}

export interface ReminderLogWithDetails extends ReminderLog {
  reminders: {
    type: ReminderType
    appointments: {
      customer_name: string
      customer_phone: string
      appointment_at: string
      service: string | null
    }
  }
}
