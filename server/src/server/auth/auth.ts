import { supabaseServer } from '../supabase.server'

export enum LoginStatus {
  ACTIVE = 'active',
  INCOMPLETE = 'incomplete',
  NOT_FOUND = 'not_found',
}

export async function checkUserStatus(params: { email?: string; userId?: string }) {
  const { email, userId } = params
  
  let query = supabaseServer.from('profiles').select('*')
  
  if (email) {
    query = query.eq('email', email)
  } else if (userId) {
    query = query.eq('id', userId)
  } else {
    throw new Error('Either email or userId must be provided')
  }

  const { data: profile, error } = await query.single()

  if (error || !profile) {
    return { status: LoginStatus.NOT_FOUND, profile: null }
  }

  return { status: LoginStatus.ACTIVE, profile }
}

export async function ensureProfile(userId: string, email?: string) {
  const payload: any = {
    id: userId,
    updated_at: new Date().toISOString(),
  }
  
  if (email) payload.email = email

  const { error } = await supabaseServer.from('profiles').upsert(payload)
  
  if (error) {
    console.error('Error ensuring profile:', error)
    throw error
  }
}

export function extractExternalAccountId(provider: string, creds: any): string {
  let extId: string | undefined

  if (provider === 'gcp') {
    extId = creds.project_id
  } else if (provider === 'aws') {
    extId = creds.account_id || creds.aws_account_id
    if (!extId && creds.role_arn) {
      const parts = creds.role_arn.split(':')
      if (parts.length >= 5) {
        extId = parts[4]
      }
    }
  } else {
    extId = creds.account_id || creds.project_id
  }

  if (!extId) {
    throw new Error(
      `Could not extract external_account_id for provider '${provider}'. ` +
      `Expected keys: GCP=project_id, AWS=account_id or role_arn`
    )
  }
  return extId
}
