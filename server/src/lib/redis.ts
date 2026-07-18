import Redis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379'

if (!process.env.REDIS_URL) {
  console.warn('Warning: REDIS_URL not set in process.env. Using fallback localhost.')
}

export const redis = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 1
})
