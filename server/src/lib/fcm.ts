import crypto from 'crypto';

function base64url(str: string | Buffer): string {
  const buf = typeof str === 'string' ? Buffer.from(str) : str;
  return buf.toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export async function getFcmAccessToken(): Promise<string> {
  const clientEmail = process.env.FCM_CLIENT_EMAIL;
  const privateKey = process.env.FCM_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!clientEmail || !privateKey) {
    throw new Error('FCM_CLIENT_EMAIL and FCM_PRIVATE_KEY must be defined in environment variables');
  }

  const header = {
    alg: 'RS256',
    typ: 'JWT'
  };

  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  };

  const encodedHeader = base64url(JSON.stringify(header));
  const encodedClaims = base64url(JSON.stringify(claims));
  const signatureInput = `${encodedHeader}.${encodedClaims}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signatureInput);
  const signature = signer.sign(privateKey);
  const encodedSignature = base64url(signature);

  const jwt = `${signatureInput}.${encodedSignature}`;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Failed to obtain FCM access token: ${JSON.stringify(data)}`);
  }

  return data.access_token;
}

export async function sendDirectFcmNotification(deviceToken: string, payload: { message: string; button: boolean; timestamp?: string }): Promise<any> {
  const accessToken = await getFcmAccessToken();
  const projectId = process.env.FCM_PROJECT_ID;

  if (!projectId) {
    throw new Error('FCM_PROJECT_ID must be defined in environment variables');
  }

  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

  const body = {
    message: {
      token: deviceToken,
      data: {
        message: payload.message,
        button: String(payload.button),
        timestamp: payload.timestamp || new Date().toISOString()
      },
      notification: {
        title: '🚨 FinGuard Alert',
        body: payload.message.replace(/`/g, '')
      },
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channelId: 'default'
        }
      }
    }
  };

  const response = await fetch(fcmUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`
    },
    body: JSON.stringify(body)
  });

  const resJson = await response.json();
  if (!response.ok) {
    throw new Error(`Direct FCM Send failed: ${JSON.stringify(resJson)}`);
  }

  return resJson;
}
