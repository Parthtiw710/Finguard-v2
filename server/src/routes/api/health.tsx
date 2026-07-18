import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        console.log('PING /api/health received at:', new Date().toISOString())
        return new Response(
          JSON.stringify({ message: 'API is healthy', status: 'ok' }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
            },
          }
        )
      },
    },
  },
})