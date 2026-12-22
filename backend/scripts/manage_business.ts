#!/usr/bin/env tsx
/*
 * Usage: npm run manage:business
 */

import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import { ask } from './lib/prompt'
import { validateMinLength } from './lib/validate'

dotenv.config()

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY missing')
    process.exit(1)
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
})

interface iBusiness {
    id: string
    name: string
    order_prefix: string
    is_active: boolean
    suspended_at: string | null
    suspended_reason: string | null
    created_at: string
}

const SELECT_COLUMNS = 'id, name, order_prefix, is_active, suspended_at, suspended_reason, created_at'

async function listBusinesses(): Promise<iBusiness[]> {
    const { data, error } = await db
        .from('businesses')
        .select(SELECT_COLUMNS)
        .order('created_at', { ascending: false })

    if (error) {
        console.error(`Failed to fetch businesses: ${error.message}`)
        process.exit(1)
    }

    return (data ?? []) as iBusiness[]
}

function printBusinesses(businesses: iBusiness[]): void {
    console.log('\nBusinesses')
    console.log('─'.repeat(70))
    if (businesses.length === 0) {
        console.log('  (none provisioned yet)')
    }
    businesses.forEach((b) => {
        const status = b.is_active ? 'ACTIVE' : 'SUSPENDED'
        console.log(`  [${b.order_prefix}]  ${b.name}`)
        console.log(`      id: ${b.id}`)
        console.log(`      status: ${status}${b.is_active ? '' : `  (since ${b.suspended_at})`}`)
        if (!b.is_active && b.suspended_reason) {
            console.log(`      reason: ${b.suspended_reason}`)
        }
    })
    console.log('─'.repeat(70) + '\n')
}

// Match on either the full UUID or the (much easier to type) order prefix.
function findBusiness(businesses: iBusiness[], query: string): iBusiness | null {
    const q = query.trim().toLowerCase()
    return (
        businesses.find((b) => b.id.toLowerCase() === q) ??
        businesses.find((b) => b.order_prefix.toLowerCase() === q) ??
        null
    )
}

async function suspendBusiness(id: string, reason: string): Promise<iBusiness> {
    const { data: current, error: fetchErr } = await db
        .from('businesses')
        .select(SELECT_COLUMNS)
        .eq('id', id)
        .single()

    if (fetchErr || !current) throw new Error('Business not found.')
    if ((current as iBusiness).is_active === false) {
        throw new Error('Business is already suspended.')
    }

    const { data, error } = await db
        .from('businesses')
        .update({
            is_active: false,
            suspended_at: new Date().toISOString(),
            suspended_reason: reason.trim(),
        })
        .eq('id', id)
        .select(SELECT_COLUMNS)
        .single()

    if (error || !data) throw new Error(`Failed to suspend business: ${error?.message}`)
    return data as iBusiness
}

async function reactivateBusiness(id: string): Promise<iBusiness> {
    const { data: current, error: fetchErr } = await db
        .from('businesses')
        .select(SELECT_COLUMNS)
        .eq('id', id)
        .single()

    if (fetchErr || !current) throw new Error('Business not found.')
    if ((current as iBusiness).is_active === true) {
        throw new Error('Business is already active.')
    }

    const { data, error } = await db
        .from('businesses')
        .update({
            is_active: true,
            suspended_at: null,
            suspended_reason: null,
        })
        .eq('id', id)
        .select(SELECT_COLUMNS)
        .single()

    if (error || !data) throw new Error(`Failed to reactivate business: ${error?.message}`)
    return data as iBusiness
}

async function main(): Promise<void> {
    console.log('\nCloud Mare — Manage Business (Platform Admin CLI)')
    console.log('Direct DB access, bypasses the platform API. Switch to the')
    console.log('platform-admin UI for this once it exists.')

    const businesses = await listBusinesses()
    printBusinesses(businesses)

    if (businesses.length === 0) {
        console.log('Nothing to manage yet — run `npm run provision` first.')
        process.exit(0)
    }

    const query = await ask('Order prefix or business ID to act on (blank to quit): ')
    if (!query.trim()) {
        console.log('No input given. Exiting.')
        process.exit(0)
    }

    const business = findBusiness(businesses, query)
    if (!business) {
        console.error(`No business found matching "${query}".`)
        process.exit(1)
    }

    console.log(
        `\nSelected: ${business.name} [${business.order_prefix}] — currently ${business.is_active ? 'ACTIVE' : 'SUSPENDED'}`
    )

    try {
        if (business.is_active) {
            const confirm = await ask('Type "suspend" to confirm, anything else to cancel: ')
            if (confirm.trim().toLowerCase() !== 'suspend') {
                console.log('Cancelled. No changes made.')
                process.exit(0)
            }

            const reason = await ask('Suspension reason (10–500 characters): ')
            const reasonErr = validateMinLength('Suspension reason', reason.trim(), 10, 500)
            if (reasonErr) {
                console.error(`\n${reasonErr}`)
                process.exit(1)
            }

            const updated = await suspendBusiness(business.id, reason)
            console.log(`\nSuspended "${updated.name}" at ${updated.suspended_at}.`)
            console.log('Every user at this business will be rejected by verifyToken on their next request.')
        } else {
            const confirm = await ask('Type "reactivate" to confirm, anything else to cancel: ')
            if (confirm.trim().toLowerCase() !== 'reactivate') {
                console.log('Cancelled. No changes made.')
                process.exit(0)
            }

            const updated = await reactivateBusiness(business.id)
            console.log(`\nReactivated "${updated.name}".`)
        }
    } catch (err) {
        console.error(`\nFailed: ${(err as Error).message}`)
        process.exit(1)
    }

    process.exit(0)
}

main().catch((err) => {
    console.error('Unexpected error:', err)
    process.exit(1)
})