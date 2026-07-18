import { createFileRoute } from '@tanstack/react-router'
import crypto from 'crypto'
import { IngestionWorker } from '../../server/worker/worker.server'

async function verifyGoogleOidcToken(token: string): Promise<boolean> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;

    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      console.warn('❌ Token has expired');
      return false;
    }

    // Check issuer
    const allowedIssuers = ['https://accounts.google.com', 'accounts.google.com', 'https://scheduler.googleapis.com'];
    if (!allowedIssuers.includes(payload.iss)) {
      console.warn(`❌ Invalid token issuer: ${payload.iss}`);
      return false;
    }

    // Fetch Google public certificates (PEM format)
    const certsResponse = await fetch('https://www.googleapis.com/oauth2/v1/certs');
    if (!certsResponse.ok) {
      console.warn('❌ Failed to fetch Google public certs');
      return false;
    }
    const certs = await certsResponse.json();
    const cert = certs[header.kid];

    if (!cert) {
      console.warn(`❌ Certificate kid '${header.kid}' not found in Google certs`);
      return false;
    }

    // Verify cryptographic signature
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const signatureBuffer = Buffer.from(signatureB64, 'base64url');

    return verifier.verify(cert, signatureBuffer);
  } catch (err: any) {
    console.error('❌ OIDC verification exception:', err.message);
    return false;
  }
}

export const Route = createFileRoute('/api/cron-sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const authHeader = request.headers.get('Authorization') || '';
          const isDev = process.env.NODE_ENV === 'development';

          let authenticated = false;

          if (isDev && (!authHeader || authHeader === 'Bearer dev-bypass')) {
            console.log('🔌 Local development: bypassing OIDC authentication.');
            authenticated = true;
          } else if (authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7);
            authenticated = await verifyGoogleOidcToken(token);
          }

          if (!authenticated) {
            return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Google OIDC ID token' }), {
              status: 401,
              headers: { 'Content-Type': 'application/json' }
            });
          }

          console.log('🔄 [CRON SYNC] Initiating consolidated ingestion worker cycle...');
          const worker = new IngestionWorker();
          const summary = await worker.runSyncCycle();

          return new Response(JSON.stringify({
            status: 'success',
            cycle_summary: summary
          }), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            }
          });
        } catch (err: any) {
          console.error('❌ Error during /api/cron-sync execution:', err.message);
          return new Response(JSON.stringify({ error: err.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      },
      OPTIONS: async () => {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
          }
        })
      }
    }
  }
})
