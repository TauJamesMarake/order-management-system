import { createClient } from '@supabase/supabase-js'
import { supabase } from '../db/supabase'
import { iUser } from '../types'

const anonClient = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
)

function toOneRecord<T>(data: T | T[] | null | undefined): T | null {
  if (data == null) return null
  return Array.isArray(data) ? (data[0] ?? null) : data
}

export interface iLoginResult {
  token: string
  refresh_token: string
  user: {
    id: string
    email: string
    full_name: string
    role: string
    business_id: string
    business_name: string
  }
}

export class AuthOperationError extends Error {
  constructor(message: string, public readonly statusCode: number) {
    super(message)
    this.name = 'AuthOperationError'
  }
}

// POST /api/auth/login
export async function login(
  email: string,
  password: string
): Promise<iLoginResult> {
  const { data, error } = await anonClient.auth.signInWithPassword({
    email,
    password,
  })

  if (error || !data.session || !data.user) {
    throw new Error('Invalid email or password.')
  }

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select(`
      id,
      email,
      full_name,
      role,
      is_active,
      business_id,
      business:businesses!inner (
        name,
        is_active
      )
    `)
    .eq('id', data.user.id)
    .single()

  if (profileError || !profile) {
    throw new Error('User account not found. Contact your administrator.')
  }

  if (!profile.is_active) {
    throw new Error('Your account has been deactivated. Contact your administrator.')
  }

  const business = toOneRecord(profile.business)

  if (!business || !business.is_active) {
    throw new Error(
      'This business account has been suspended. Contact the administrator.'
    )
  }

  return {
    token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    user: {
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      role: profile.role,
      business_id: profile.business_id,
      business_name: business.name,
    },
  }
}

// POST /api/auth/logout
export async function logout(token: string): Promise<void> {
  const { error } = await anonClient.auth.signOut()

  if (error) {
    console.error('[AuthService] Logout error:', error.message)
  }
}

// GET /api/auth/me
export async function getMe(userId: string): Promise<iUser> {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', userId)
    .single()

  if (error || !data) throw new Error('User not found.')
  return data as iUser
}

// POST /api/auth/reset-password
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await anonClient.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.CLIENT_URL}/reset-password`,
  })

  if (error) {
    console.error('[AuthService] Password reset error:', error.message)
  }
}

// POST /api/auth/update-password
export async function updatePassword(
  accessToken: string,
  refreshToken: string,
  password: string
): Promise<void> {
  const recoveryClient = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data: session, error: sessionError } = await recoveryClient.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  })

  if (sessionError || !session.user) {
    throw new AuthOperationError(
      sessionError?.status && sessionError.status < 500
        ? 'This password reset link is invalid or has expired.'
        : 'Password update is temporarily unavailable.',
      sessionError?.status && sessionError.status < 500 ? 400 : 500
    )
  }

  const { error } = await recoveryClient.auth.updateUser({ password })
  if (error) {
    throw new AuthOperationError(
      error.status && error.status < 500
        ? error.message
        : 'Password update is temporarily unavailable.',
      error.status && error.status < 500 ? 400 : 500
    )
  }
}

// POST /api/auth/change-password
export async function changePassword(
  userId: string,
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const verificationClient = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data, error } = await verificationClient.auth.signInWithPassword({
    email,
    password: currentPassword,
  })

  if (error?.status === 429) {
    throw new AuthOperationError('Too many password attempts. Please try again later.', 429)
  }
  if (error && error.status && error.status < 500) {
    throw new AuthOperationError('Current password is incorrect.', 400)
  }
  if (error) {
    throw new AuthOperationError('Password verification is temporarily unavailable.', 500)
  }
  if (!data.user || data.user.id !== userId) {
    throw new AuthOperationError('Current password is incorrect.', 400)
  }

  const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
    password: newPassword,
  })

  if (updateError) {
    throw new AuthOperationError('Password update is temporarily unavailable.', 500)
  }
}