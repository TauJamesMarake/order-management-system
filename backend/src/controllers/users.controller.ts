import { Request, Response } from 'express'
import { z } from 'zod'
import { sendSuccess, sendError } from '../utils/response'
import * as UsersService from '../services/users.service'

const CreateUserSchema = z.object({
    email: z.string().email('Invalid email.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    full_name: z.string().min(2).max(255),
    role: z.enum(['admin', 'clerk', 'viewer']),
})

const AdminUpdateSchema = z.object({
    full_name: z.string().min(2).max(255).optional(),
    role: z.enum(['admin', 'clerk', 'viewer']).optional(),
    is_active: z.boolean().optional(),
}).refine(d => Object.keys(d).length > 0, { message: 'At least one field required.' })

const SelfUpdateSchema = z.object({
    full_name: z.string().min(2).max(255),
})

const USER_ROLES = ['admin', 'clerk', 'viewer'] as const

type UserRole = (typeof USER_ROLES)[number]

function parseUserRoleFilter(value: unknown): UserRole | undefined {
    if (Array.isArray(value)) {
        return parseUserRoleFilter(value[0])
    }

    if (typeof value !== 'string') {
        return undefined
    }

    const normalized = value.trim().toLowerCase()
    return USER_ROLES.includes(normalized as UserRole) ? (normalized as UserRole) : undefined
}

type CreateUserPayload = z.infer<typeof CreateUserSchema>
type AdminUpdatePayload = z.infer<typeof AdminUpdateSchema>

// GET /api/users
// Admin only
export async function getUsers(req: Request, res: Response): Promise<void> {
    try {
        const isActiveValue = req.query.is_active
        const filters: { role?: UserRole; is_active?: boolean } = {
            role: parseUserRoleFilter(req.query.role),
            is_active: Array.isArray(isActiveValue)
                ? isActiveValue[0] === 'true'
                : typeof isActiveValue === 'string'
                    ? isActiveValue === 'true'
                    : undefined,
        }

        const users = await UsersService.getUsers(filters, req.user!.business_id, req.tenantSupabase!)
        sendSuccess(res, users)
    } catch (err) {
        console.error('[getUsers]', err)
        sendError(res, 'Failed to fetch users.')
    }
}

// GET /api/users/:id
export async function getUserById(req: Request<{ id: string }>, res: Response): Promise<void> {
    try {
        const { id } = req.params
        const requestingUser = req.user!
        console.error('[getUserById] handler reached', { requesterId: requestingUser.id, requesterBiz: requestingUser.business_id, targetId: id })


        if (requestingUser.role !== 'admin' && requestingUser.id !== id) {
            sendError(res, 'Access denied. You can only view your own profile.', 403)
            return
        }

        const user = await UsersService.getUserById(id, req.user!.business_id, req.tenantSupabase!)
        sendSuccess(res, user)
    } catch (err) {
        console.error('[getUserById]', err)
        const status = 404
        sendError(res, 'Failed to fetch user.', status)
    }
}

// POST /api/users
// Admin only
export async function createUser(req: Request, res: Response): Promise<void> {
    try {
        const parsed = CreateUserSchema.safeParse(req.body)
        if (!parsed.success) {
            sendError(res, 'Validation failed.', 400, parsed.error.flatten().fieldErrors)
            return
        }

        const dto: CreateUserPayload = parsed.data

        const user = await UsersService.createUser(dto, req.user!.business_id, req.tenantSupabase!)
        sendSuccess(res, user, 'User created successfully.', 201)
    } catch (err) {
        console.error('[createUser]', err)
        sendError(res, 'Failed to create user.', 500)
    }
}

// PATCH /api/users/:id
export async function updateUser(req: Request<{ id: string }>, res: Response): Promise<void> {
    try {
        const { id } = req.params
        const requestingUser = req.user!
        const isAdmin = requestingUser.role === 'admin'
        const isSelf = requestingUser.id === id

        if (!isAdmin && !isSelf) {
            sendError(res, 'Access denied. You can only update your own profile.', 403)
            return
        }

        /* Non-admins use the restricted schema */
        const schema = isAdmin ? AdminUpdateSchema : SelfUpdateSchema
        const parsed = schema.safeParse(req.body)
        if (!parsed.success) {
            sendError(res, 'Validation failed.', 400, parsed.error.flatten().fieldErrors)
            return
        }

        const safePayload: AdminUpdatePayload = isAdmin
            ? parsed.data
            : { full_name: (parsed.data as { full_name: string }).full_name }

        const updated = await UsersService.updateUser(id, safePayload, req.user!.business_id, req.tenantSupabase!)
        sendSuccess(res, updated, 'User updated successfully.')
    } catch (err) {
        console.error('[updateUser]', err)
        sendError(res, 'Failed to update user.', 500)
    }
}

// PATCH /api/users/:id/deactivate
// Admin only
export async function deactivateUser(req: Request<{ id: string }>, res: Response): Promise<void> {
    try {
        const { id } = req.params

        // Prevent an admin from locking themselves out
        if (req.user!.id === id) {
            sendError(res, 'You cannot deactivate your own account.', 400)
            return
        }

        const user = await UsersService.deactivateUser(id, req.user!.business_id, req.tenantSupabase!)
        sendSuccess(res, user, 'User deactivated successfully.')
    } catch (err) {
        console.error('[deactivateUser]', err)
        sendError(res, 'Failed to deactivate user.', 500)
    }
}

// PATCH /api/users/:id/reactivate
// Admin only
export async function reactivateUser(req: Request<{ id: string }>, res: Response): Promise<void> {
    try {
        const { id } = req.params
        const user = await UsersService.reactivateUser(id, req.user!.business_id, req.tenantSupabase!)
        sendSuccess(res, user, 'User reactivated successfully.')
    } catch (err) {
        console.error('[reactivateUser]', err)
        sendError(res, 'Failed to reactivate user.', 500)
    }
}