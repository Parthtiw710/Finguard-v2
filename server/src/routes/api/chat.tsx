import { createFileRoute } from '@tanstack/react-router'
import { supabaseServer } from '../../server/supabase.server'

export const Route = createFileRoute('/api/chat')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => ({}))
          const message = (body.message || '').toLowerCase()
          const userId = body.userId || null

          if (!userId) {
            return new Response(
              JSON.stringify({
                status: 'success',
                bot_message: 'Please login/register.'
              }),
              {
                status: 200,
                headers: {
                  'Content-Type': 'application/json',
                  'Access-Control-Allow-Origin': '*',
                  'Access-Control-Allow-Methods': 'POST, OPTIONS',
                  'Access-Control-Allow-Headers': 'Content-Type'
                }
              }
            )
          }

          // Fetch context from database, filtered by user_id
          const { data: accounts } = await supabaseServer
            .from('cloud_accounts')
            .select('account_name, provider, is_active')
            .eq('user_id', userId)
            .limit(5)

          const { data: billing } = await supabaseServer
            .from('billing_data')
            .select('cost_usd, event_time, is_anomaly, cost_saved_usd, audit_log_message')
            .order('event_time', { ascending: false })
            .eq('user_id', userId)
            .limit(10)

          const geminiApiKey = process.env.GEMINI_API_KEY
          let bot_message = ''

          if (geminiApiKey) {
            try {
              const systemPrompt = `You are Finguard's AI Assistant.
Context:
- Connected Cloud Accounts: ${JSON.stringify(accounts || [])}
- Recent Billing and Cost Optimization events: ${JSON.stringify(billing || [])}

Rules:
1. Directly answer the query in under 15 words strictly.
2. You MUST include counts: \`${accounts?.length || 0}\` active accounts and \`${(billing || []).filter(b => b.is_anomaly).length}\` anomalies.
3. Do not include conversational greetings. Use backticks for numbers.`

              const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent`
              const response = await fetch(url, {
                method: 'POST',
                headers: {
                  'x-goog-api-key': geminiApiKey,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  contents: [
                    {
                      parts: [
                        { text: `${systemPrompt}\n\nUser query: "${body.message || ''}"` }
                      ]
                    }
                  ],
                  generationConfig: {
                    maxOutputTokens: 40
                  }
                })
              })

              if (response.ok) {
                const resData = await response.json()
                bot_message = resData.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ''
              }
            } catch (err: any) {
              console.error('⚠️ Gemini API call failed:', err.message)
            }
          }

          // Fallback keyword matching if Gemini API fails or key is missing
          if (!bot_message) {
            if (message.includes('hello') || message.includes('hi ') || message.includes('hey')) {
              bot_message = "Hello! I am your `Finguard Assistant`. I can help you monitor your `cloud accounts`, view `cost anomalies`, or check `system status`."
            } else if (message.includes('account') || message.includes('provider') || message.includes('aws') || message.includes('gcp')) {
              if (accounts && accounts.length > 0) {
                const list = accounts.map(a => `\`${a.account_name}\` (${a.provider.toUpperCase()}) is active: \`${a.is_active}\``).join(', ')
                bot_message = `Here are your connected cloud accounts: ${list}.`
              } else {
                bot_message = "You currently have no connected cloud accounts. Connect an account on the `landing page` to start monitoring."
              }
            } else if (message.includes('status') || message.includes('anomaly') || message.includes('alert') || message.includes('log')) {
              const anomalies = billing?.filter(b => b.is_anomaly) || []
              const auditLogs = billing?.filter(b => b.audit_log_message) || []
              if (anomalies.length > 0) {
                bot_message = `Finguard has detected \`${anomalies.length} active cost anomalies\`. Latest: \`${anomalies[0].audit_log_message || 'Unusual cost spike'}\`.`
              } else if (auditLogs.length > 0) {
                bot_message = `Your system status is secure. Latest auto-optimization log: \`${auditLogs[0].audit_log_message}\`.`
              } else {
                bot_message = "All systems are running optimally. No active cost anomalies or alerts detected."
              }
            } else if (message.includes('save') || message.includes('cost') || message.includes('money')) {
              const totalSaved = billing?.reduce((sum, b) => sum + Number(b.cost_saved_usd || 0), 0) || 0
              bot_message = `Finguard Autopilot has saved you \`$${totalSaved.toFixed(2)}\` in total cloud expenses through automated resource downscaling.`
            } else {
              bot_message = "I'm not sure about that. Try asking about your `accounts`, `alerts`, `savings`, or `system status`!"
            }
          }

          return new Response(
            JSON.stringify({
              status: 'success',
              bot_message
            }),
            {
              status: 200,
              headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type'
              }
            }
          )
        } catch (err: any) {
          return new Response(
            JSON.stringify({ status: 'error', message: err.message }),
            {
              status: 500,
              headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*'
              }
            }
          )
        }
      },
      OPTIONS: async () => {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
          }
        })
      }
    }
  }
})
