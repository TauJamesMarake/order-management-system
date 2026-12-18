import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { platformGet, platformPatch } from '@/lib/platformHttp'
import { T } from '@/lib/theme'
import { usePlatformAuthStore } from '@/stores/platformAuth.store'

interface iBusiness {
    id: string
    name: string
    order_prefix: string
    is_active: boolean
    suspended_at: string | null
    suspended_reason: string | null
    created_at: string
}

export function PlatformBusinessesPage() {
    const navigate = useNavigate()
    const queryClient = useQueryClient()
    const admin = usePlatformAuthStore((state) => state.admin)
    const logout = usePlatformAuthStore((state) => state.logout)

    const businessesQuery = useQuery({
        queryKey: ['platform', 'businesses'],
        queryFn: () => platformGet<iBusiness[]>('/platform/businesses'),
    })

    const statusMutation = useMutation({
        mutationFn: ({ business, action }: { business: iBusiness; action: 'suspend' | 'reactivate' }) =>
            action === 'suspend'
                ? platformPatch<iBusiness>(`/platform/businesses/${business.id}/suspend`, {
                    reason: 'Suspended by a platform administrator.',
                })
                : platformPatch<iBusiness>(`/platform/businesses/${business.id}/reactivate`),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['platform', 'businesses'] })
        },
    })

    const handleLogout = () => {
        logout()
        navigate('/platform/login', { replace: true })
    }

    return (
        <main style={{ minHeight: '100vh', background: T.offWhite, color: T.inkPrimary }}>
            <header
                style={{
                    height: 72,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 32px',
                    background: T.deepTeal,
                    color: T.white,
                }}
            >
                <div>
                    <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                        COMS Platform
                    </div>
                    <div style={{ marginTop: 4, fontSize: 14, opacity: 0.85 }}>{admin?.full_name ?? admin?.email}</div>
                </div>
                <button
                    type="button"
                    onClick={handleLogout}
                    style={{ border: '1px solid rgba(255,255,255,0.35)', borderRadius: 8, background: 'transparent', color: T.white, padding: '9px 12px', cursor: 'pointer' }}
                >
                    Sign out
                </button>
            </header>

            <section style={{ maxWidth: 1120, margin: '0 auto', padding: '40px 24px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, marginBottom: 20 }}>
                    <div>
                        <p style={{ margin: '0 0 6px', color: T.orange, fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                            Platform operations
                        </p>
                        <h1 style={{ margin: 0, fontSize: 28 }}>Businesses</h1>
                    </div>
                    {businessesQuery.data && (
                        <span style={{ color: T.inkSecondary, fontSize: 13 }}>{businessesQuery.data.length} tenants</span>
                    )}
                </div>

                {businessesQuery.isPending && <p role="status">Loading businesses...</p>}
                {businessesQuery.isError && (
                    <div role="alert" style={{ padding: 16, borderRadius: 8, background: '#FCEAE5', color: T.rust }}>
                        {businessesQuery.error.message}
                    </div>
                )}

                {businessesQuery.data && (
                    <div style={{ overflowX: 'auto', border: `1px solid ${T.mutedCream}`, borderRadius: 8, background: T.white }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead>
                                <tr style={{ color: T.inkSecondary, fontSize: 12, textTransform: 'uppercase' }}>
                                    <th style={{ padding: '14px 16px' }}>Business</th>
                                    <th style={{ padding: '14px 16px' }}>Prefix</th>
                                    <th style={{ padding: '14px 16px' }}>Status</th>
                                    <th style={{ padding: '14px 16px' }}>Created</th>
                                    <th style={{ padding: '14px 16px' }}><span style={{ float: 'right' }}>Action</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {businessesQuery.data.map((business) => (
                                    <tr key={business.id} style={{ borderTop: `1px solid ${T.mutedCream}`, fontSize: 14 }}>
                                        <td style={{ padding: '16px' }}>
                                            <div style={{ fontWeight: 700 }}>{business.name}</div>
                                            {business.suspended_reason && (
                                                <div style={{ marginTop: 4, color: T.inkSecondary, fontSize: 12 }}>{business.suspended_reason}</div>
                                            )}
                                        </td>
                                        <td style={{ padding: '16px', fontFamily: 'monospace' }}>{business.order_prefix}</td>
                                        <td style={{ padding: '16px' }}>
                                            <span
                                                style={{
                                                    display: 'inline-block',
                                                    borderRadius: 999,
                                                    padding: '5px 9px',
                                                    background: business.is_active ? '#DCEFEA' : '#FCEAE5',
                                                    color: business.is_active ? T.success : T.rust,
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                }}
                                            >
                                                {business.is_active ? 'Active' : 'Suspended'}
                                            </span>
                                        </td>
                                        <td style={{ padding: '16px', color: T.inkSecondary }}>
                                            {new Date(business.created_at).toLocaleDateString()}
                                        </td>
                                        <td style={{ padding: '16px', textAlign: 'right' }}>
                                            <button
                                                type="button"
                                                disabled={statusMutation.isPending}
                                                onClick={() => statusMutation.mutate({
                                                    business,
                                                    action: business.is_active ? 'suspend' : 'reactivate',
                                                })}
                                                style={{
                                                    minWidth: 96,
                                                    border: `1px solid ${business.is_active ? T.rust : T.teal}`,
                                                    borderRadius: 8,
                                                    background: 'transparent',
                                                    color: business.is_active ? T.rust : T.success,
                                                    padding: '8px 10px',
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                {business.is_active ? 'Suspend' : 'Reactivate'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {statusMutation.isError && (
                    <p role="alert" style={{ color: T.rust, fontSize: 13 }}>
                        {statusMutation.error.message}
                    </p>
                )}
            </section>
        </main>
    )
}

export default PlatformBusinessesPage
