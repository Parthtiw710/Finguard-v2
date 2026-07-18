import { createFileRoute } from '@tanstack/react-router'
import { GoogleOAuthProvider } from '@react-oauth/google'
import ArcOpsLanding from '../components/FinGuardLanding'
import Header from '../components/Header'
import { useState, useEffect } from 'react'
import { loadSession } from '../components/Header'

import { CloudModal } from '../components/CloudModal'

const GOOGLE_CLIENT_ID = '773898027189-825ivu81ta3hf5rtn8i6bvgf231os358.apps.googleusercontent.com'

/**
 * App.tsx — lean shell.
 * All auth state (login, register, Google SSO, session)
 * lives inside <Header />. The landing page only needs an open-auth callback,
 * which we expose via a custom event so the two components stay decoupled.
 */
function App() {
  /** Opens the sign-in modal that lives inside Header */
  const openAuth = () => {
    window.dispatchEvent(new CustomEvent('arcops:open-auth'))
  }
  const [isLoggedIn, setIsLoggedIn] = useState(() => !!loadSession())
  const [userId, setUserId] = useState(() => loadSession()?.user_id || '')
  const [cloudOpen, setCloudOpen] = useState(false)
  const token = loadSession()?.arcops_token || ''

  useEffect(() => {
    const sync = () => {
      const user = loadSession()
      setIsLoggedIn(!!user)
      setUserId(user?.user_id || '')
    }
    const t = setInterval(sync, 2000)
    window.addEventListener('storage', sync)
    return () => {
      clearInterval(t)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => {
    const openCloud = () => setCloudOpen(true)
    window.addEventListener('arcops:open-cloud', openCloud)
    return () => window.removeEventListener('arcops:open-cloud', openCloud)
  }, [])

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      {/* Header manages: AuthModal, session, Google OAuth */}
      <Header />
      {/* Landing page — no auth logic here */}
      <ArcOpsLanding onOpenAuth={openAuth} isLoggedIn={isLoggedIn} userId={userId} />

      {cloudOpen && token && (
        <CloudModal
          token={token}
          onClose={() => setCloudOpen(false)}
          onUnauthorized={() => {
            setCloudOpen(false)
            window.dispatchEvent(new CustomEvent('arcops:session-expired'))
          }}
        />
      )}
    </GoogleOAuthProvider>
  )
}

export const Route = createFileRoute('/')({ component: App })
