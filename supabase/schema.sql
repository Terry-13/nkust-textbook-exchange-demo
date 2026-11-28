-- Supabase schema for the NKUST textbook exchange platform.
-- Apply in Supabase SQL Editor. Only verified @nkust.edu.tw users may access rows.

create schema if not exists private;
create or replace function private.is_nkust_account()
returns boolean language sql stable security invoker set search_path = '' as $$
  select coalesce(lower(auth.jwt() ->> 'email') like '%@nkust.edu.tw', false);
$$;

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  author text not null default '', isbn text not null default '',
  course text not null default '',
  subject text not null default '其他課程',
  cover_path text not null default '',
  condition text not null check (condition in ('全新','良好','普通','有使用痕跡')),
  price integer not null default 0 check (price between 0 and 100000),
  note text not null default '' check (char_length(note) <= 1000),
  campus text not null default '',
  status text not null default 'available'
    check (status in ('available','reserved','exchanged','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.books add column if not exists subject text not null default '其他課程';
alter table public.books add column if not exists cover_path text not null default '';
create index if not exists books_status_created_idx on public.books (status, created_at desc);
create index if not exists books_isbn_idx on public.books (isbn) where isbn <> '';
create index if not exists books_course_idx on public.books (course);
create index if not exists books_title_idx on public.books (title);

create table if not exists public.exchange_requests (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  message text not null default '' check (char_length(message) <= 500),
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','cancelled','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, requester_id)
);
create index if not exists requests_book_idx on public.exchange_requests (book_id, created_at desc);
create index if not exists requests_user_idx on public.exchange_requests (requester_id, created_at desc);

create table if not exists public.book_status_history (
  id bigint generated always as identity primary key,
  book_id uuid not null references public.books(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  old_status text, new_status text not null,
  changed_at timestamptz not null default now()
);
create index if not exists history_book_idx on public.book_status_history (book_id, changed_at desc);

create or replace function private.record_book_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.book_status_history (book_id, changed_by, old_status, new_status)
    values (new.id, new.seller_id, null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.book_status_history (book_id, changed_by, old_status, new_status)
    values (new.id, auth.uid(), old.status, new.status);
  end if;
  return new;
end;
$$;
drop trigger if exists book_status_history_trigger on public.books;
create trigger book_status_history_trigger after insert or update of status on public.books
for each row execute function private.record_book_status_change();

create or replace function private.update_timestamp()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists books_timestamp_trigger on public.books;
create trigger books_timestamp_trigger before update on public.books
for each row execute function private.update_timestamp();
drop trigger if exists requests_timestamp_trigger on public.exchange_requests;
create trigger requests_timestamp_trigger before update on public.exchange_requests
for each row execute function private.update_timestamp();

alter table public.books enable row level security;
alter table public.exchange_requests enable row level security;
alter table public.book_status_history enable row level security;

drop policy if exists "NKUST members read books" on public.books;
create policy "NKUST members read books" on public.books for select to authenticated
using (private.is_nkust_account());
drop policy if exists "NKUST members list own books" on public.books;
create policy "NKUST members list own books" on public.books for insert to authenticated
with check (private.is_nkust_account() and seller_id = auth.uid());
drop policy if exists "Owners update own books" on public.books;
create policy "Owners update own books" on public.books for update to authenticated
using (private.is_nkust_account() and seller_id = auth.uid())
with check (private.is_nkust_account() and seller_id = auth.uid());
drop policy if exists "Owners delete own books" on public.books;
create policy "Owners delete own books" on public.books for delete to authenticated
using (private.is_nkust_account() and seller_id = auth.uid());

drop policy if exists "Members create requests" on public.exchange_requests;
create policy "Members create requests" on public.exchange_requests for insert to authenticated
with check (private.is_nkust_account() and requester_id = auth.uid() and exists (
  select 1 from public.books b where b.id = book_id and b.status = 'available' and b.seller_id <> auth.uid()
));
drop policy if exists "Request participants read requests" on public.exchange_requests;
create policy "Request participants read requests" on public.exchange_requests for select to authenticated
using (private.is_nkust_account() and (requester_id = auth.uid() or exists (
  select 1 from public.books b where b.id = book_id and b.seller_id = auth.uid()
)));
drop policy if exists "Requester cancels own pending requests" on public.exchange_requests;
create policy "Requester cancels own pending requests" on public.exchange_requests for update to authenticated
using (private.is_nkust_account() and requester_id = auth.uid() and status = 'pending')
with check (private.is_nkust_account() and requester_id = auth.uid() and status = 'cancelled');
drop policy if exists "Book owner handles pending requests" on public.exchange_requests;
create policy "Book owner handles pending requests" on public.exchange_requests for update to authenticated
using (private.is_nkust_account() and status = 'pending' and exists (
  select 1 from public.books b where b.id = book_id and b.seller_id = auth.uid()
))
with check (private.is_nkust_account() and status in ('accepted','declined') and exists (
  select 1 from public.books b where b.id = book_id and b.seller_id = auth.uid()
));
drop policy if exists "Members read status history" on public.book_status_history;
create policy "Members read status history" on public.book_status_history for select to authenticated
using (private.is_nkust_account());

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_nkust_account() to authenticated;
revoke all on public.books, public.exchange_requests, public.book_status_history from anon;
grant select, insert, delete on public.books to authenticated;
revoke update on public.books from authenticated;
grant update (title, author, isbn, course, subject, cover_path, condition, price, note, campus, status)
  on public.books to authenticated;
grant select, insert on public.exchange_requests to authenticated;
revoke update on public.exchange_requests from authenticated;
grant update (message, status) on public.exchange_requests to authenticated;
grant select on public.book_status_history to authenticated;
grant usage, select on sequence public.book_status_history_id_seq to authenticated;

-- Private textbook-cover storage: users can manage only files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-covers', 'book-covers', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists "NKUST members read textbook covers" on storage.objects;
create policy "NKUST members read textbook covers" on storage.objects for select to authenticated
using (bucket_id = 'book-covers' and private.is_nkust_account());
drop policy if exists "Members upload own textbook covers" on storage.objects;
create policy "Members upload own textbook covers" on storage.objects for insert to authenticated
with check (bucket_id = 'book-covers' and private.is_nkust_account() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Members update own textbook covers" on storage.objects;
create policy "Members update own textbook covers" on storage.objects for update to authenticated
using (bucket_id = 'book-covers' and private.is_nkust_account() and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'book-covers' and private.is_nkust_account() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Members delete own textbook covers" on storage.objects;
create policy "Members delete own textbook covers" on storage.objects for delete to authenticated
using (bucket_id = 'book-covers' and private.is_nkust_account() and (storage.foldername(name))[1] = auth.uid()::text);

