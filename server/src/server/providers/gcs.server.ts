import { execSync } from 'child_process';

export interface GCSCredentials {
    bucket?: string;
    userId?: string;
}

export class GCSService {
    private bucket: string;

    constructor(credentials: GCSCredentials = {}) {
        this.bucket = credentials.bucket || process.env.GCP_STORAGE_BUCKET || 'finguard';
    }

    private async getAccessToken(): Promise<string | null> {
        try {
            const metadataUrl = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
            const res = await fetch(metadataUrl, {
                headers: { 'Metadata-Flavor': 'Google' },
                signal: AbortSignal.timeout(2000)
            });
            if (res.ok) {
                const data = await res.json();
                return data.access_token || null;
            }
        } catch {
        }

        try {
            const token = execSync('gcloud auth print-access-token', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
            if (token) {
                console.log('🔑 [gcloud] Found active local gcloud CLI credential token.');
                return token;
            }
        } catch {
        }

        return null;
    }
    async uploadBuffer(key: string, buffer: Uint8Array | Buffer, contentType: string): Promise<string> {
        let cleanKey = key;
        if (cleanKey.startsWith('/')) {
            cleanKey = cleanKey.slice(1);
        }

        const accessToken = await this.getAccessToken();
        if (!accessToken) {
            throw new Error(`GCS upload failed: No active access token available (gcloud login required locally).`);
        }

        try {
            const uploadUrl = `https://storage.googleapis.com/upload/storage/v1/b/${this.bucket}/o?uploadType=media&name=${encodeURIComponent(cleanKey)}`;
            const res = await fetch(uploadUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': contentType
                },
                body: buffer as any
            });

            if (!res.ok) {
                const errorText = await res.text();
                throw new Error(`GCS upload buffer response status failed: ${res.statusText} - ${errorText}`);
            }

            const publicUrl = `https://storage.googleapis.com/${this.bucket}/${cleanKey}`;
            console.log(`☁️ [GCS] Uploaded buffer successfully to: ${publicUrl}`);
            return publicUrl;
        } catch (error: any) {
            console.error(`❌ [GCS] Upload Buffer Exception: ${error.message}`);
            throw error;
        }
    }

    async downloadBuffer(key: string): Promise<Buffer> {
        let cleanKey = key;
        if (cleanKey.startsWith('/')) {
            cleanKey = cleanKey.slice(1);
        }

        const accessToken = await this.getAccessToken();
        if (!accessToken) {
            throw new Error(`GCS download failed: No active access token available (gcloud login required locally).`);
        }

        try {
            const downloadUrl = `https://storage.googleapis.com/storage/v1/b/${this.bucket}/o/${encodeURIComponent(cleanKey)}?alt=media`;
            const res = await fetch(downloadUrl, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`
                }
            });

            if (!res.ok) {
                throw new Error(`GCS download buffer response status failed: ${res.statusText}`);
            }

            const arrayBuffer = await res.arrayBuffer();
            return Buffer.from(arrayBuffer);
        } catch (error: any) {
            console.error(`❌ [GCS] Download Buffer Exception for ${cleanKey}: ${error.message}`);
            throw error;
        }
    }
}
