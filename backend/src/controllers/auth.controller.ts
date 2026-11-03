import { Request, Response } from 'express'
import { z } from 'zod'
import { sendSuccess, sendError } from '../utils/response'
import * as AuthService from '../services/auth.service'

const LoginSchema = z.object({
  email: z.string().email('Invalid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
})

const ResetSchema = z.object({
  email: z.string().email('Invalid email address.'),
})

const UpdatePasswordSchema = z.object({
  access_token: z.string().min(1, 'Reset access token is required.'),
  refresh_token: z.string().min(1, 'Reset refresh token is required.'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password must be no more than 72 characters.'),
})

const ChangePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required.'),
  new_password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .max(72, 'Password must be no more than 72 characters.'),
})

// POST /api/auth/login
export async function login(req: Request, res: Response): Promise<void> {
  try {
    const parsed = LoginSchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(res, 'Validation failed.', 400, parsed.error.flatten().fieldErrors)
      return
    }

    const result = await AuthService.login(parsed.data.email, parsed.data.password)

    sendSuccess(res, result, 'Login successful.')
  } catch (err) {
    // Use 401 for auth failures, not 500
    const status = err instanceof Error ? 401 : 500
    sendError(res, 'Login failed.', status)
  }
}

// POST /api/auth/logout
export async function logout(req: Request, res: Response): Promise<void> {
  try {
    const token = req.headers.authorization?.split(' ')[1] ?? ''
    await AuthService.logout(token)
    sendSuccess(res, null, 'Logged out successfully.')
  } catch (err) {
    // Always return 200 on logout — client should clear token regardless
    sendSuccess(res, null, 'Logged out.')
  }
}

// GET /api/auth/me
export async function getMe(req: Request, res: Response): Promise<void> {
  try {
    const profile = await AuthService.getMe(req.user!.id) // just to be guaranteed
    sendSuccess(res, profile)
  } catch (err) {
    sendError(res, 'Failed to fetch profile.', 500)
  }
}

// POST /api/auth/reset-password
export async function requestPasswordReset(req: Request, res: Response): Promise<void> {
  try {
    const parsed = ResetSchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(res, 'Validation failed.', 400, parsed.error.flatten().fieldErrors)
      return
    }

    await AuthService.requestPasswordReset(parsed.data.email)

    sendSuccess(res, null, 'If email is registered, a reset link has been sent.')
  } catch (err) {
    sendSuccess(res, null, 'If email is registered, a reset link has been sent.')
  }
}

// POST /api/auth/update-password
export async function updatePassword(req: Request, res: Response): Promise<void> {
  const parsed = UpdatePasswordSchema.safeParse(req.body)
  if (!parsed.success) {
    sendError(res, 'Validation failed.', 400, parsed.error.flatten().fieldErrors)
    return
  }

  try {
    await AuthService.updatePassword(
      parsed.data.access_token,
      parsed.data.refresh_token,
      parsed.data.password
    )
    sendSuccess(res, null, 'Password updated successfully. Please sign in with your new password.')
  } catch (err) {
    if (err instanceof AuthService.AuthOperationError) {
      if (err.statusCode >= 500) console.error('[updatePassword]', err.message)
      sendError(res, err.message, err.statusCode)
      return
    }

    console.error('[updatePassword] Unexpected error:', err)
    sendError(res, 'Password update failed.', 500)
  }
}

// POST /api/auth/change-password
export async function changePassword(req: Request, res: Response): Promise<void> {
  const parsed = ChangePasswordSchema.safeParse(req.body)
  if (!parsed.success) {
    sendError(res, 'Validation failed.', 400, parsed.error.flatten().fieldErrors)
    return
  }

  try {
    const user = req.user
    if (!user) {
      sendError(res, 'Authentication required.', 401)
      return
    }

    await AuthService.changePassword(
      user.id,
      user.email,
      parsed.data.current_password,
      parsed.data.new_password
    )
    sendSuccess(res, null, 'Password updated. Please sign in again with your new password.')
  } catch (err) {
    if (err instanceof AuthService.AuthOperationError) {
      if (err.statusCode >= 500) console.error('[changePassword]', err.message)
      sendError(res, err.message, err.statusCode)
      return
    }

    console.error('[changePassword] Unexpected error:', err)
    sendError(res, 'Password update failed.', 500)
  }
}