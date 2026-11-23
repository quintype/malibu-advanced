-- CWV Inspector - Supabase Access Control Setup & RLS Policies
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)

-- 1. Ensure table structure and unique constraint
CREATE TABLE IF NOT EXISTS public.user_access (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure name column exists if table was already created
ALTER TABLE public.user_access ADD COLUMN IF NOT EXISTS name TEXT;

-- 2. Grant table permissions to PostgREST roles (Required for service_role and authenticated users)
GRANT ALL ON TABLE public.user_access TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_access TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role, authenticated;

-- 3. Enable Row Level Security
ALTER TABLE public.user_access ENABLE ROW LEVEL SECURITY;

-- 4. Clean up existing policies if any
DROP POLICY IF EXISTS "Users can view own access" ON public.user_access;
DROP POLICY IF EXISTS "Users can insert own pending request" ON public.user_access;
DROP POLICY IF EXISTS "Admins can view all requests" ON public.user_access;
DROP POLICY IF EXISTS "Admins can update user status" ON public.user_access;

-- 5. RLS Security Policies
-- Policy A: Authenticated users can read only their own access record
CREATE POLICY "Users can view own access"
  ON public.user_access FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Policy B: Authenticated users can ONLY insert a 'pending' request for themselves with role 'user'
-- (Prevents normal users from approving themselves or setting role to admin)
CREATE POLICY "Users can insert own pending request"
  ON public.user_access FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND role = 'user'
  );

-- Policy C: Admins can view all access records
CREATE POLICY "Admins can view all requests"
  ON public.user_access FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_access ua
      WHERE ua.user_id = auth.uid() AND ua.role = 'admin' AND ua.status = 'approved'
    )
  );

-- Policy D: Admins can update user status (approve, reject, revoke)
CREATE POLICY "Admins can update user status"
  ON public.user_access FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_access ua
      WHERE ua.user_id = auth.uid() AND ua.role = 'admin' AND ua.status = 'approved'
    )
  );

-- 6. Seed initial admin account
INSERT INTO public.user_access (user_id, email, name, status, role)
SELECT id, email, COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', 'Admin User'), 'approved', 'admin'
FROM auth.users
WHERE email = 's.giri@quintype.com'
ON CONFLICT (user_id) DO UPDATE
SET status = 'approved', role = 'admin', name = COALESCE(public.user_access.name, EXCLUDED.name), updated_at = now();

