import { useState, type FormEvent, type CSSProperties, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { patch, post } from '@/lib/http'
import { useAuthStore } from '@/stores/auth.store'
import { SideBar } from '@/components/SideBar'
import { TopBar } from '@/components/TopBar'
import { T } from '@/components/ColorPalette'
import type { iUser } from '@/types'

const APP_VERSION = '1.0.0'

const cardStyle: CSSProperties = {
  backgroundColor: T.white,
  border: `1px solid ${T.mutedCream}`,
  borderRadius: 16,
  padding: 24,
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '11px 12px',
  border: `1px solid ${T.mutedCream}`,
  borderRadius: 8,
  backgroundColor: T.panelBg,
  color: T.inkPrimary,
  fontSize: 13,
  fontFamily: 'inherit',
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 16,
      padding: '12px 0',
      borderBottom: `1px solid ${T.mutedCream}80`,
    }}>
      <span style={{ color: T.inkSecondary, fontSize: 13 }}>{label}</span>
      <span style={{ color: T.inkPrimary, fontSize: 13, fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere' }}>
        {value}
      </span>
    </div>
  )
}

function LegalDisclosure({
  title,
  summary,
  children,
}: {
  title: string
  summary: string
  children: ReactNode
}) {
  return (
    <details style={{ ...cardStyle, padding: 0 }}>
      <summary style={{
        padding: '20px 24px',
        color: T.inkPrimary,
        fontSize: 14,
        fontWeight: 700,
        cursor: 'pointer',
      }}>
        {title}
        <span style={{ display: 'block', marginTop: 5, color: T.inkSecondary, fontSize: 12, fontWeight: 400 }}>
          {summary}
        </span>
      </summary>
      <div style={{
        padding: '0 24px 22px',
        color: T.inkSecondary,
        fontSize: 13,
        lineHeight: 1.7,
      }}>
        {children}
      </div>
    </details>
  )
}

export default function SettingsPage() {
  const navigate = useNavigate()
  const { user, token, setAuth, clearAuth } = useAuthStore()
  const [isEditingName, setIsEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(user?.full_name ?? '')
  const [profileError, setProfileError] = useState<string | null>(null)
  const [passwords, setPasswords] = useState({
    current: '',
    next: '',
    confirm: '',
  })
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const profileMutation = useMutation({
    mutationFn: (fullName: string) => patch<iUser>(`/users/${user!.id}`, { full_name: fullName }),
    onSuccess: (updated) => {
      if (user && token) setAuth({ ...user, full_name: updated.full_name }, token)
      setNameDraft(updated.full_name)
      setIsEditingName(false)
      setProfileError(null)
    },
    onError: (error: Error) => setProfileError(error.message),
  })

  const passwordMutation = useMutation({
    mutationFn: () => post<null>('/auth/change-password', {
      current_password: passwords.current,
      new_password: passwords.next,
    }),
    onSuccess: () => {
      clearAuth()
      navigate('/login', { replace: true, state: { passwordChanged: true } })
    },
    onError: (error: Error) => setPasswordError(error.message),
  })

  if (!user) return null

  function saveName() {
    const trimmed = nameDraft.trim()
    if (trimmed.length < 2) {
      setProfileError('Name must be at least 2 characters.')
      return
    }
    profileMutation.mutate(trimmed)
  }

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordError(null)

    if (passwords.next.length < 8) {
      setPasswordError('New password must be at least 8 characters.')
      return
    }
    if (passwords.next.length > 72) {
      setPasswordError('New password must be no more than 72 characters.')
      return
    }
    if (passwords.next !== passwords.confirm) {
      setPasswordError('New passwords do not match.')
      return
    }

    passwordMutation.mutate()
  }

  const fieldLabelStyle: CSSProperties = {
    display: 'block',
    marginBottom: 6,
    color: T.inkSecondary,
    fontSize: 12,
    fontWeight: 600,
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: T.mutedCream, fontFamily: 'Inter, sans-serif' }}>
      <SideBar activePage="settings" />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <TopBar title="settings" searchValue="" onSearchChange={() => { }} showSearch={false} />

        <main style={{
          width: '100%',
          maxWidth: 1120,
          margin: '0 auto',
          padding: '32px clamp(16px, 4vw, 40px) 48px',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: 0, color: T.inkPrimary, fontSize: 22, fontWeight: 700 }}>Account &amp; application settings</h2>
              <p style={{ margin: '7px 0 0', color: T.inkSecondary, fontSize: 13, lineHeight: 1.6 }}>
                Manage your account details, sign-in security and information about this application.
              </p>
            </div>

            {/* Sign Out Btn */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  clearAuth()
                  navigate('/login', { replace: true })
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  border: `1px solid ${T.rust}35`,
                  borderRadius: 8,
                  padding: '11px 16px',
                  backgroundColor: T.white,
                  color: T.rust,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Sign out
              </button>
            </div>
          </div>

          <section style={cardStyle} aria-labelledby="account-heading">
            <h3 id="account-heading" style={{ margin: 0, color: T.inkPrimary, fontSize: 16 }}>Account profile</h3>
            <p style={{ margin: '5px 0 18px', color: T.inkSecondary, fontSize: 12 }}>
              Your identity and workspace access in the order management system.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingBottom: 18, borderBottom: `1px solid ${T.mutedCream}` }}>
              <div style={{ minWidth: 220, flex: 1 }}>
                {isEditingName ? (
                  <>
                    <label htmlFor="settings-full-name" style={fieldLabelStyle}>Full name</label>
                    <input
                      id="settings-full-name"
                      autoFocus
                      value={nameDraft}
                      maxLength={120}
                      onChange={(event) => setNameDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') saveName()
                        if (event.key === 'Escape') {
                          setNameDraft(user.full_name)
                          setIsEditingName(false)
                          setProfileError(null)
                        }
                      }}
                      style={inputStyle}
                    />
                    {profileError && <p role="alert" style={{ margin: '6px 0 0', color: T.rust, fontSize: 12 }}>{profileError}</p>}
                  </>
                ) : (
                  <>
                    <p style={{ margin: 0, color: T.inkPrimary, fontSize: 16, fontWeight: 700 }}>{user.full_name || 'System User'}</p>
                    <p style={{ margin: '5px 0 0', color: T.inkSecondary, fontSize: 13, overflowWrap: 'anywhere' }}>{user.email}</p>
                  </>
                )}
              </div>

              {isEditingName ? (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={saveName}
                    disabled={profileMutation.isPending}
                    style={{ border: 0, borderRadius: 8, padding: '10px 16px', backgroundColor: T.deepTeal, color: T.white, fontWeight: 700, cursor: 'pointer' }}
                  >
                    {profileMutation.isPending ? 'Saving…' : 'Save name'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(user.full_name)
                      setIsEditingName(false)
                      setProfileError(null)
                    }}
                    style={{ border: `1px solid ${T.mutedCream}`, borderRadius: 8, padding: '10px 16px', backgroundColor: T.white, color: T.inkSecondary, fontWeight: 600, cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(user.full_name)
                    setProfileError(null)
                    setIsEditingName(true)
                  }}
                  style={{ border: `1px solid ${T.mutedCream}`, borderRadius: 8, padding: '10px 16px', backgroundColor: T.white, color: T.deepTeal, fontWeight: 700, cursor: 'pointer' }}
                >
                  Edit name
                </button>
              )}
            </div>

            <InfoRow label="Business" value={user.business_name || 'Not assigned'} />
            <InfoRow label="Business ID" value={user.business_id || 'Not assigned'} />
            <InfoRow label="Assigned role" value={user.role} />

            <div style={{ marginTop: 16, padding: 14, borderRadius: 10, backgroundColor: `${T.teal}12`, display: 'flex', gap: 10 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, marginTop: 4, flex: '0 0 8px', borderRadius: '50%', backgroundColor: T.deepTeal }} />
              <div>
                <p style={{ margin: 0, color: T.inkPrimary, fontSize: 12, fontWeight: 700 }}>Workspace access is role-scoped</p>
                <p style={{ margin: '4px 0 0', color: T.inkSecondary, fontSize: 12, lineHeight: 1.5 }}>
                  Your account role and business workspace determine which records and features you can access.
                </p>
              </div>
            </div>
          </section>

          <section style={cardStyle} aria-labelledby="security-heading">
            <div style={{ marginBottom: 18 }}>
              <h3 id="security-heading" style={{ margin: 0, color: T.inkPrimary, fontSize: 16 }}>Sign-in &amp; security</h3>
              <p style={{ margin: '5px 0 0', color: T.inkSecondary, fontSize: 12 }}>
                Verify your current password before choosing a new one. You will need to sign in again after the change.
              </p>
            </div>

            <form onSubmit={submitPassword} style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label htmlFor="current-password" style={fieldLabelStyle}>Current password</label>
                <input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={passwords.current}
                  onChange={(event) => setPasswords((current) => ({ ...current, current: event.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <label htmlFor="new-password" style={fieldLabelStyle}>New password</label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={passwords.next}
                  onChange={(event) => setPasswords((current) => ({ ...current, next: event.target.value }))}
                  style={inputStyle}
                />
                <p style={{ margin: '5px 0 0', color: T.inkGhost, fontSize: 11 }}>Use 8–72 characters.</p>
              </div>
              <div>
                <label htmlFor="confirm-password" style={fieldLabelStyle}>Confirm new password</label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={passwords.confirm}
                  onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
                  style={inputStyle}
                />
              </div>

              {passwordError && <p role="alert" style={{ margin: 0, color: T.rust, fontSize: 13 }}>{passwordError}</p>}

              <div>
                <button
                  type="submit"
                  disabled={passwordMutation.isPending}
                  style={{
                    border: 0,
                    borderRadius: 8,
                    padding: '11px 16px',
                    backgroundColor: passwordMutation.isPending ? T.inkGhost : T.deepTeal,
                    color: T.white,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: passwordMutation.isPending ? 'wait' : 'pointer',
                  }}
                >
                  {passwordMutation.isPending ? 'Updating password…' : 'Update password'}
                </button>
              </div>
            </form>
          </section>

          <section style={cardStyle} aria-labelledby="about-heading">
            <h3 id="about-heading" style={{ margin: 0, color: T.inkPrimary, fontSize: 16 }}>About this application</h3>
            <p style={{ margin: '5px 0 12px', color: T.inkSecondary, fontSize: 12 }}>
              Product and publisher information.
            </p>
            <InfoRow label="Application" value="Cloudmare Order Management System (COMS)" />
            <InfoRow label="Version" value={APP_VERSION} />
            <InfoRow label="Product owner" value="Cloudmare" />
            <InfoRow label="Copyright" value={`© ${new Date().getFullYear()} Cloudmare`} />
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16 }}>
            <LegalDisclosure title="Terms and conditions" summary="Guidelines for using this application and your account.">
              <p style={{ margin: '0 0 10px' }}>
                COMS is provided for authorized business users to manage order and related workspace information. Access is subject to your assigned role and the arrangements made by your business.
              </p>
              <p style={{ margin: '0 0 10px' }}>
                Keep your sign-in credentials private, use the application only for authorized and lawful business purposes, and ensure information you submit is accurate. Do not attempt to access another business workspace or bypass assigned permissions.
              </p>
              <p style={{ margin: 0 }}>
                Your business administrator is the point of contact for account access, workspace-specific requirements, and applicable service terms.
              </p>
            </LegalDisclosure>

            <LegalDisclosure title="Privacy policy" summary="How account and workspace information is used in COMS.">
              <p style={{ margin: '0 0 10px' }}>
                COMS processes account details such as your name, email address, role and business association, along with order and customer information entered by users in your workspace.
              </p>
              <p style={{ margin: '0 0 10px' }}>
                This information is used to authenticate users, provide role-based access, operate order-management features, and support the service. Access to workspace information is limited according to account permissions.
              </p>
              <p style={{ margin: 0 }}>
                Ask your business administrator about workspace data retention, correction or deletion, and direct privacy questions to the administrator responsible for your account.
              </p>
            </LegalDisclosure>
          </div>

          {/* <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => {
                clearAuth()
                navigate('/login', { replace: true })
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                border: `1px solid ${T.rust}35`,
                borderRadius: 8,
                padding: '11px 16px',
                backgroundColor: T.white,
                color: T.rust,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Sign out
            </button>
          </div> */}
        </main>
      </div>
    </div>
  )
}
