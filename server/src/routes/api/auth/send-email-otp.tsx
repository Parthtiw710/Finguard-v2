import { createFileRoute } from '@tanstack/react-router'
import { supabaseServer } from '@/server'

export const Route = createFileRoute('/api/auth/send-email-otp')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
  const { email } = await request.json()

  if (!email) {
    return Response.json({ detail: 'Email is required' }, { status: 400 })
  }

  try {
    const { error } = await supabaseServer.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    })

    if (error) throw error

    return Response.json({ message: 'OTP sent to your email' })
  } catch (err: any) {
    return Response.json(
      { detail: err.message || 'Failed to send OTP' },
      { status: 400 }
    )
  }
      },
    },
  },
})
