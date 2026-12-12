-- Thiệp Đôi — bảng invitations (chạy trong Supabase SQL Editor).
-- RLS BẬT và KHÔNG có policy công khai: chỉ SERVICE_ROLE_KEY mới đọc/ghi
-- được (key này bypass RLS). Anon key KHÔNG đọc được bảng này — app chỉ
-- gọi qua API route máy chủ, không bao giờ gọi Supabase từ trình duyệt.
-- Trạng thái: draft / preview_for_print / locked_for_print / paid_online
-- (luồng cũ) + confirmed / reviewed / printed (bảng duyệt mới, giai đoạn 2):
--   draft            nháp, đang sửa
--   preview_for_print đã gửi khách duyệt in
--   confirmed        khách đã chốt — chờ duyệt
--   reviewed         đã duyệt — chờ in
--   printed          đã in
--   locked_for_print chốt in kiểu cũ (admin chốt) — tương đương confirmed
--   paid_online      đã trả tiền thiệp online
-- confirmed_at = giờ khách bấm Chốt (customerConfirmedAt trong app).

create table if not exists public.invitations (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  custom_texts jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  edit_token text not null default '',
  history jsonb not null default '[]'::jsonb,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  preview_token text not null default '',
  guest_token text not null default '',
  guest_tokens jsonb not null default '{}'::jsonb,
  payment_memo text not null default '',
  locked_at timestamptz,
  preview_expires_at timestamptz,
  paid_at timestamptz,
  paid_amount numeric,
  paid_ref text,
  paid_template_id text,
  paid_memo text,
  reconcile_log jsonb not null default '[]'::jsonb,
  edited_fields jsonb not null default '[]'::jsonb,
  manual_list jsonb not null default '[]'::jsonb
);

create index if not exists invitations_status_idx on public.invitations (status);
create index if not exists invitations_updated_at_idx on public.invitations (updated_at desc);
create index if not exists invitations_confirmed_at_idx on public.invitations (confirmed_at desc nulls last);

alter table public.invitations enable row level security;
-- Cố tình KHÔNG tạo policy: chỉ service_role (bypass RLS) mới truy cập.
-- Đừng thêm policy public/anon cho bảng này.

-- =====================================================================
-- TÙY CHỌN — MIGRATION TƯƠNG LAI, KHÔNG BẮT BUỘC, CHƯA CẦN CHẠY.
-- =====================================================================
-- Hiện tại app KHÔNG đọc/ghi hai bảng dưới đây:
--   * Mốc phễu khách lưu trong invitations.history (kind "phễu",
--     label = mã bước) — xem src/lib/funnel.ts.
--   * RSVP khách mời lưu trong invitations.messages (from "rsvp",
--     text = JSON) — xem src/lib/rsvp.ts.
-- Cách lưu chung jsonb chạy ngay không cần đổi schema. Chỉ khi lượng
-- thiệp/RSVP lớn tới mức cần truy vấn phễu toàn hệ thống hoặc đếm ghế
-- bằng SQL mới tách bảng riêng; lúc đó chạy phần dưới đây, backfill từ
-- history/messages, rồi mới đổi code sang bảng mới. Chạy sớm cũng vô
-- hại (bảng trống, RLS bật, không policy) nhưng không có tác dụng gì.

create table if not exists public.funnel_events (
  id bigint generated always as identity primary key,
  invitation_id text not null references public.invitations (id) on delete cascade,
  step text not null check (step in (
    'open_link', 'print_lock', 'see_offer', 'choose_template',
    'add_photos', 'payment', 'create_guest_links', 'first_guest_sent'
  )),
  at timestamptz not null default now(),
  -- Chỉ lần đầu mỗi bước mỗi thiệp, khớp luật dedupe của app hiện tại.
  unique (invitation_id, step)
);

create index if not exists funnel_events_step_at_idx
  on public.funnel_events (step, at);

alter table public.funnel_events enable row level security;
-- Cố tình KHÔNG tạo policy: chỉ service_role (bypass RLS) mới truy cập.

create table if not exists public.rsvps (
  id bigint generated always as identity primary key,
  invitation_id text not null references public.invitations (id) on delete cascade,
  guest_name text not null check (char_length(guest_name) between 1 and 80),
  attending text not null check (attending in ('yes', 'no', 'maybe')),
  party_size integer not null default 1 check (party_size between 1 and 10),
  note text not null default '' check (char_length(note) <= 300),
  at timestamptz not null default now(),
  -- Cùng tên gửi lại thì cập nhật dòng cũ (upsert), khớp luật app hiện tại.
  unique (invitation_id, guest_name)
);

create index if not exists rsvps_invitation_idx
  on public.rsvps (invitation_id, attending);

alter table public.rsvps enable row level security;
-- Cố tình KHÔNG tạo policy: chỉ service_role (bypass RLS) mới truy cập.
