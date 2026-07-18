import { createFileRoute } from '@tanstack/react-router'
import { checkUserStatus, LoginStatus, ensureProfile, supabaseServer } from '@/server'

const INTERNAL_SECRET = process.env.INTERNAL_SECRET || ''

export const Route = createFileRoute('/api/auth/verify-app')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const { secret, user_email, app_type } = await request.json()

        if (!secret || !user_email) {
          return Response.json(
            { detail: 'secret and user_email are required' },
            { status: 400 }
          )
        }

        try {
          // 1. Verify INTERNAL_SECRET (from Firebase/Expo mobile app)
          if (secret !== INTERNAL_SECRET) {
            return Response.json(
              { detail: 'Invalid secret' },
              { status: 401 }
            )
          }

          // 2. Check user status
          let { status, profile } = await checkUserStatus({ email: user_email })

          if (status === LoginStatus.NOT_FOUND || !profile) {
            const { data: createData, error: createError } = await supabaseServer.auth.admin.createUser({
              email: user_email,
              email_confirm: true,
            })

            if (createError) {
              const { data: listData, error: getError } = await supabaseServer.auth.admin.listUsers()
              const existingUser = listData?.users?.find((u) => u.email?.toLowerCase() === user_email.toLowerCase())
              if (getError || !existingUser) {
                throw new Error(createError.message || 'Failed to create user')
              }
              await ensureProfile(existingUser.id, user_email)
              const statusCheck = await checkUserStatus({ userId: existingUser.id })
              status = statusCheck.status
              profile = statusCheck.profile
            } else {
              await ensureProfile(createData.user.id, user_email)
              const statusCheck = await checkUserStatus({ userId: createData.user.id })
              status = statusCheck.status
              profile = statusCheck.profile
            }
          }

          // 3. Programmatically sign the user into Supabase to get a real access token
          const { data: linkData, error: linkError } = await supabaseServer.auth.admin.generateLink({
            type: 'magiclink',
            email: user_email,
          })

          if (linkError) throw linkError

          const { data: sessionData, error: sessionError } = await supabaseServer.auth.verifyOtp({
            token_hash: linkData.properties.hashed_token,
            type: 'email',
          })

          if (sessionError) throw sessionError

          return Response.json({
            status: 'active',
            access_token: sessionData.session?.access_token,
            refresh_token: sessionData.session?.refresh_token,
            user_id: profile?.id,
            email: user_email,
            app_type: app_type || 'mobile',
          })
        } catch (err: any) {
          console.error('App Verify Error:', err)
          return Response.json(
            { detail: err.message || 'Verification failed' },
            { status: 401 }
          )
        }
      },
    },
  },
})
