import { createFileRoute } from '@tanstack/react-router'
import { redis } from '../../../lib/redis'

export const Route = createFileRoute('/api/auth/save-push-token')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => ({}))
          const { email, userId, pushToken } = body

          if (!pushToken) {
            return new Response(JSON.stringify({ error: 'pushToken is required' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
            })
          }

          // Save by email (lower case) if provided
          if (email) {
            await redis.set(`finguard:push_token:${email.toLowerCase()}`, pushToken)
          }

          // Save by userId if provided
          if (userId) {
            await redis.set(`finguard:push_token:${userId}`, pushToken)
          }

          // Save globally as the latest active push token for local development and testing
          await redis.set('finguard:last_push_token', pushToken)
          console.log(`[Push Token] Registered token: ${pushToken} for user: ${userId || email || 'unknown'}`)

          return new Response(JSON.stringify({
            status: 'success',
            message: 'Push token saved successfully'
          }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'POST, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type'
            }
          })
        } catch (err: any) {
          console.error('Error in /api/auth/save-push-token handler:', err.message)
          return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
          })
        }
      },
      OPTIONS: async () => {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
          }
        })
      }
    }
  }
})
