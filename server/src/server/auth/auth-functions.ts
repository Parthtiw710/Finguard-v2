import { createServerFn } from '@tanstack/react-start'
import { supabaseServer } from '../supabase.server'
import { checkUserStatus, ensureProfile, LoginStatus, extractExternalAccountId } from './auth'

/**
 * 1. Google SSO verification server function
 */
export const verifyGoogleSSO = createServerFn({ method: 'POST' })
  .validator((data: { access_token: string }) => data)
  .handler(async ({ data }) => {
    try {
      const { access_token } = data
      if (!access_token) {
        throw new Error('access_token is required')
      }

      // 1. Verify identity with Google
      const googleRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${access_token}` },
      })

      if (!googleRes.ok) {
        throw new Error('Google rejected the Access Token')
      }

      const googleData = await googleRes.json()
      const email: string = googleData.email

      if (!email) {
        throw new Error('Could not retrieve email from Google')
      }

      // 2. Check if user already exists in profiles table
      const { status, profile } = await checkUserStatus({ email })

      let userId: string

      if (status === LoginStatus.NOT_FOUND) {
        // Create user programmatically
        const { data: created, error: createError } =
          await supabaseServer.auth.admin.createUser({
            email,
            email_confirm: true,
          })

        if (createError) {
          if (!createError.message.toLowerCase().includes('already registered')) {
            throw createError
          }
          // Fetch existing user
          const { data: list } = await supabaseServer.auth.admin.listUsers()
          const existing = list?.users?.find((u) => u.email === email)
          if (!existing) throw new Error('Could not resolve existing auth user')
          userId = existing.id
        } else {
          userId = created.user.id
        }

        // Ensure profile row exists
        await ensureProfile(userId, email)
      } else {
        userId = profile!.id
      }

      // 3. Generate a real Supabase session
      const { data: linkData, error: linkError } =
        await supabaseServer.auth.admin.generateLink({
          type: 'magiclink',
          email,
        })

      if (linkError) throw linkError

      const { data: sessionData, error: sessionError } =
        await supabaseServer.auth.verifyOtp({
          token_hash: linkData.properties.hashed_token,
          type: 'email',
        })

      if (sessionError) throw sessionError

      const { profile: finalProfile } = await checkUserStatus({ userId })

      return {
        status: 'active' as const,
        access_token: sessionData.session?.access_token,
        user_id: userId,
        email,
        needsName: !finalProfile?.name,
        name: finalProfile?.name || null
      }
    } catch (err: any) {
      console.error('verifyGoogleSSO error:', err)
      throw new Error(err.message || 'Authentication failed')
    }
  })

/**
 * 2. Logout user server function
 */
export const logoutUser = createServerFn({ method: 'POST' })
  .handler(async () => {
    try {
      await supabaseServer.auth.signOut()
      return { status: 'success' as const, message: 'Logged out successfully' }
    } catch (err: any) {
      throw new Error(err.message || 'Logout failed')
    }
  })

/**
 * 3. Update user name server function
 */
export const updateUserName = createServerFn({ method: 'POST' })
  .validator((data: { name: string; token: string }) => data)
  .handler(async ({ data }) => {
    try {
      const { name, token } = data
      if (!token) {
        throw new Error('No active session')
      }

      const { data: { user }, error: userError } = await supabaseServer.auth.getUser(token)

      if (userError || !user) {
        throw new Error('Invalid session')
      }

      if (!name || typeof name !== 'string' || !name.trim()) {
        throw new Error('Name is required')
      }

      const { error: updateError } = await supabaseServer
        .from('profiles')
        .update({ name: name.trim(), updated_at: new Date().toISOString() })
        .eq('id', user.id)

      if (updateError) throw updateError

      return {
        status: 'success' as const,
        message: 'Name updated successfully',
        name: name.trim()
      }
    } catch (err: any) {
      throw new Error(err.message || 'Failed to update name')
    }
  })

/**
 * 4. Save cloud credentials server function
 */
export const saveCloudCredentials = createServerFn({ method: 'POST' })
  .validator((data: { provider: string; label: string; credentials: any; token: string }) => data)
  .handler(async ({ data }) => {
    try {
      const { provider, label, credentials, token } = data
      if (!token) {
        throw new Error('No active session')
      }

      const { data: { user }, error: userError } = await supabaseServer.auth.getUser(token)

      if (userError || !user) {
        throw new Error('Invalid session')
      }

      if (!provider || !label || !credentials) {
        throw new Error('provider, label, and credentials are required')
      }

      const external_account_id = extractExternalAccountId(provider.toLowerCase(), credentials)

      const { data: insertedData, error } = await supabaseServer
        .from('cloud_accounts')
        .insert({
          user_id: user.id,
          provider: provider.toLowerCase(),
          account_name: label,
          external_account_id: external_account_id,
          credentials: credentials,
        })
        .select()

      if (error) throw error

      return {
        status: 'success' as const,
        message: 'Credentials saved successfully',
        id: insertedData[0].id,
      }
    } catch (err: any) {
      throw new Error(err.message || 'Failed to save credentials')
    }
  })
