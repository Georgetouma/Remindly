-- Enable pg_cron and pg_net (run once in Supabase dashboard if not already enabled)
-- create extension if not exists pg_cron;
-- create extension if not exists pg_net;

-- ─── businesses ───────────────────────────────────────────────────────────────
create table businesses (
  id                  uuid primary key default gen_random_uuid(),
  owner_user_id       uuid not null references auth.users(id) on delete cascade,
  name                text not null default 'My Business',
  timezone            text not null default 'Asia/Beirut',
  message_template    text not null default 'Hi {name}, this is a reminder for your {service} appointment at {business_name} on {date} at {time}. Reply CANCEL to cancel.',
  subscription_status text not null default 'trialing' check (subscription_status in ('trialing','active','past_due','canceled')),
  created_at          timestamptz not null default now()
);

alter table businesses enable row level security;

create policy "owners can manage own business"
  on businesses for all
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

-- ─── appointments ─────────────────────────────────────────────────────────────
create table appointments (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references businesses(id) on delete cascade,
  customer_name    text not null,
  customer_phone   text not null,
  appointment_at   timestamptz not null,
  service          text,
  status           text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  created_at       timestamptz not null default now()
);

alter table appointments enable row level security;

create policy "business owners manage appointments"
  on appointments for all
  using (
    business_id in (
      select id from businesses where owner_user_id = auth.uid()
    )
  )
  with check (
    business_id in (
      select id from businesses where owner_user_id = auth.uid()
    )
  );

-- ─── reminders ────────────────────────────────────────────────────────────────
create table reminders (
  id              uuid primary key default gen_random_uuid(),
  appointment_id  uuid not null references appointments(id) on delete cascade,
  business_id     uuid not null references businesses(id) on delete cascade,
  scheduled_for   timestamptz not null,
  type            text not null check (type in ('24h','2h')),
  status          text not null default 'pending' check (status in ('pending','sent','failed')),
  sent_at         timestamptz
);

alter table reminders enable row level security;

create policy "business owners manage reminders"
  on reminders for all
  using (
    business_id in (
      select id from businesses where owner_user_id = auth.uid()
    )
  )
  with check (
    business_id in (
      select id from businesses where owner_user_id = auth.uid()
    )
  );

-- ─── reminder_logs ────────────────────────────────────────────────────────────
create table reminder_logs (
  id             uuid primary key default gen_random_uuid(),
  reminder_id    uuid not null references reminders(id) on delete cascade,
  twilio_sid     text,
  status         text not null,
  error_message  text,
  created_at     timestamptz not null default now()
);

alter table reminder_logs enable row level security;

create policy "business owners view reminder logs"
  on reminder_logs for select
  using (
    reminder_id in (
      select r.id from reminders r
      join businesses b on b.id = r.business_id
      where b.owner_user_id = auth.uid()
    )
  );

-- Service role can insert logs (Edge Function uses service role)
create policy "service role insert reminder logs"
  on reminder_logs for insert
  with check (true);

-- ─── Trigger: auto-create business row on user signup ─────────────────────────
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into businesses (owner_user_id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'business_name', 'My Business'));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- ─── Trigger: auto-create reminders when appointment is inserted ───────────────
create or replace function create_appointment_reminders()
returns trigger language plpgsql as $$
begin
  -- 24h reminder
  insert into reminders (appointment_id, business_id, scheduled_for, type)
  values (new.id, new.business_id, new.appointment_at - interval '24 hours', '24h');

  -- 2h reminder
  insert into reminders (appointment_id, business_id, scheduled_for, type)
  values (new.id, new.business_id, new.appointment_at - interval '2 hours', '2h');

  return new;
end;
$$;

create trigger on_appointment_created
  after insert on appointments
  for each row execute procedure create_appointment_reminders();

-- ─── pg_cron job: fire Edge Function every 5 minutes ─────────────────────────
-- Run this after enabling pg_cron in your Supabase project:
--
-- select cron.schedule(
--   'send-due-reminders',
--   '*/5 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/send-due-reminders',
--     headers := '{"Authorization": "Bearer <SERVICE_ROLE_KEY>", "Content-Type": "application/json"}'::jsonb,
--     body := '{}'::jsonb
--   )
--   $$
-- );
