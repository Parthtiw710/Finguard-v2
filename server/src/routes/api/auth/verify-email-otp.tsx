import { createFileRoute } from '@tanstack/react-router'
import { ensureProfile, checkUserStatus, supabaseServer } from '@/server'

export const Route = createFileRoute('/api/auth/verify-email-otp')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
  const { email, otp } = await request.json()

  if (!email || !otp) {
    return Response.json(
      { detail: 'Email and OTP are required' },
      { status: 400 }
    )
  }

  try {
    let data: Awaited<ReturnType<typeof supabaseServer.auth.verifyOtp>>['data'] | null = null
    let error: Awaited<ReturnType<typeof supabaseServer.auth.verifyOtp>>['error'] | null = null

    ;({ data, error } = await supabaseServer.auth.verifyOtp({
      email,
      token: otp,
      type: 'signup',
    }))

    if (error) {
      ;({ data, error } = await supabaseServer.auth.verifyOtp({
        email,
        token: otp,
        type: 'magiclink',
      }))
    }

    if (error) throw error

    if (!data.session || !data.user) {
      return Response.json(
        { detail: 'Session creation failed' },
        { status: 400 }
      )
    }

    // Ensure profile exists
    await ensureProfile(data.user.id, data.user.email)
    const { profile } = await checkUserStatus({ userId: data.user.id })

    return Response.json(
      {
        message: 'Email verified',
        status: 'active',
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        user_id: data.user.id,
        profile: profile,
        needsName: !profile?.name,
        name: profile?.name || null
      },
      { status: 200 }
    )
  } catch (err: any) {
    return Response.json(
      { detail: err.message || 'OTP verification failed' },
      { status: 400 }
    )
  }
      },
    },
  },
})
