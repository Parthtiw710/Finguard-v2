import { createFileRoute } from '@tanstack/react-router'
import { redis } from '../../lib/redis'
import { sendDirectFcmNotification } from '../../lib/fcm'

export const Route = createFileRoute('/api/get-message')({
  server: {
    handlers: {
      GET: async () => {
        try {
          // Get all scheduled optimizations from Redis
          const optIds = await redis.zrange('finguard:scheduled_optimizations', 0, -1)

          for (const optId of optIds) {
            const alertStr = await redis.get(`finguard:app_alert:${optId}`)
            if (alertStr) {
              try {
                const data = JSON.parse(alertStr)
                if (!data.user_response) {
                  const buttonVal = data.button === true || data.button === 'true'

                  // Check if we need to trigger push notification for this alert
                  const pushSentKey = `finguard:push_sent:${optId}`
                  const alreadySent = await redis.get(pushSentKey)
                  if (!alreadySent) {
                    let pushToken = null
                    if (data.userid) {
                      pushToken = await redis.get(`finguard:push_token:${data.userid}`)
                    }
                    if (!pushToken) {
                      pushToken = await redis.get('finguard:last_push_token')
                    }

                    if (pushToken) {
                      console.log(`[get-message] Triggering direct FCM push notification to token: ${pushToken}`)
                      try {
                        await sendDirectFcmNotification(pushToken, {
                          message: data.message,
                          button: buttonVal,
                          timestamp: data.timestamp || new Date().toISOString()
                        })
                        // Mark as sent in Redis (expires in 2 hours)
                        await redis.set(pushSentKey, 'true', 'EX', 7200)
                      } catch (pushErr: any) {
                        console.error('[get-message] Failed to send direct FCM notification:', pushErr.message)
                      }
                    }
                  }

                  return new Response(JSON.stringify({
                    message: data.message,
                    button: buttonVal,
                    timestamp: data.timestamp || new Date().toISOString()
                  }), {
                    status: 200,
                    headers: {
                      'Content-Type': 'application/json',
                      'Access-Control-Allow-Origin': '*',
                      'Access-Control-Allow-Methods': 'GET, OPTIONS'
                    }
                  })
                }
              } catch (e) {
                continue
              }
            }
          }

          return new Response(JSON.stringify({ error: 'No active message found' }), {
            status: 404,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'GET, OPTIONS'
            }
          })
        } catch (err: any) {
          console.error('Error in /api/get-message handler:', err.message)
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
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
          }
        })
      }
    }
  }
})
