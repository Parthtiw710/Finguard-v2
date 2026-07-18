import React, { useState } from 'react';
import { Cloud, X, CheckCircle2, AlertTriangle, Loader2, Check } from 'lucide-react';
import { saveCloudCredentials } from '../server/auth/auth-functions';

export type CloudProvider = 'aws' | 'gcp';

export interface CloudModalProps {
  token: string;
  onClose: () => void;
  onUnauthorized: () => void;
}

export const CloudModal: React.FC<CloudModalProps> = ({ token, onClose, onUnauthorized }) => {
  const [provider, setProvider] = useState<CloudProvider>('aws');
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [awsCopied, setAwsCopied] = useState(false);
  const [gcpCopied, setGcpCopied] = useState(false);
  const [awsPolicyCopied, setAwsPolicyCopied] = useState(false);
  const [gcpCommandCopied, setGcpCommandCopied] = useState(false);

  const [awsRoleArn, setAwsRoleArn] = useState('');
  const [awsExternalId, setAwsExternalId] = useState('');
  const [awsRegion, setAwsRegion] = useState('us-east-1');

  const [gcpProjectId, setGcpProjectId] = useState('');
  const [gcpDatasetId, setGcpDatasetId] = useState('billing_dataset');
  const [gcpBillingAccountId, setGcpBillingAccountId] = useState('');

  const ArcOpsAwsArn = 'arn:aws:iam::617206995683:user/ArcOps_Billing_Viewer';
  const ArcOpsGcpSA = 'arcops-billing-viewer@bustling-wharf-485615-s9.iam.gserviceaccount.com';

  const AWS_SAFETY_SHIELD_JSON = `{\n  "Version": "2012-10-17",\n  "Statement": [{\n    "Sid": "NoDeleteSafetyShield",\n    "Effect": "Deny",\n    "Action": ["ec2:TerminateInstances","ec2:Delete*","rds:DeleteDBInstance","rds:DeleteDBCluster","s3:DeleteBucket","s3:DeleteObject","autoscaling:DeleteAutoScalingGroup"],\n    "Resource": "*"\n  }]\n}`;

  const GCP_SAFETY_SHIELD_JSON = `{\n  "displayName": "Deny delete actions for Finguard AI",\n  "rules": [{\n    "denyRule": {\n      "deniedPrincipals": ["principal://iam.googleapis.com/projects/-/serviceAccounts/arcops-billing-viewer@bustling-wharf-485615-s9.iam.gserviceaccount.com"],\n      "deniedPermissions": ["compute.instances.delete","cloudsql.instances.delete","container.clusters.delete","storage.buckets.delete"]\n    }\n  }]\n}`;

  const projectPlaceholder = gcpProjectId.trim() || '<YOUR_PROJECT_ID>';
  const GCP_SHELL_COMMAND = `gcloud iam policies create finguard-deny-delete \\\n  --attachment-point="cloudresourcemanager.googleapis.com/projects/${projectPlaceholder}" \\\n  --kind="denypolicies" \\\n  --policy-file="safety.json"`;

  const downloadJSON = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = filename;
    document.body.appendChild(link); link.click();
    document.body.removeChild(link); URL.revokeObjectURL(url);
  };

  const copyText = async (value: string, setCopied: (v: boolean) => void) => {
    try { await navigator.clipboard.writeText(value); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /**/ }
  };

  const canSubmit = !!(label.trim() && (
    provider === 'aws' ? (awsRoleArn && awsExternalId && awsRegion) : (gcpProjectId && gcpDatasetId)
  ));

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLoading(true); setError('');
    try {
      const credentialsObj = provider === 'aws'
        ? { role_arn: awsRoleArn, external_id: awsExternalId, region: awsRegion }
        : { project_id: gcpProjectId, dataset_id: gcpDatasetId, billing_account_id: gcpBillingAccountId };
      
      await saveCloudCredentials({
        data: {
          provider,
          label,
          credentials: credentialsObj,
          token
        }
      });

      setSuccess(true); setTimeout(onClose, 1400);
    } catch (err: any) {
      if (err.message?.includes('No active session') || err.message?.includes('Invalid session')) {
        onUnauthorized();
        return;
      }
      setError(err.message || 'Failed to save credentials');
    } finally { setLoading(false); }
  };

  // shared styles
  const field: React.CSSProperties = { width: '100%', padding: '11px 14px', background: 'rgba(18,18,20,0.9)', border: '1.5px solid rgba(63,63,70,0.6)', borderRadius: 10, color: '#f4f4f5', fontSize: 13, fontFamily: "'JetBrains Mono',monospace", outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s' };
  const lbl: React.CSSProperties = { fontSize: 11, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.08em', color: '#52525b', display: 'block', marginBottom: 6 };
  const copyBtn = (copied: boolean, color: string): React.CSSProperties => ({ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 999, border: `1px solid ${color}40`, background: copied ? `${color}25` : `${color}10`, color: copied ? '#fff' : color, fontSize: 11, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s', fontFamily: 'inherit' });

  return (
    <div
      onClick={e => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(16px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
    >
      <div style={{ background: 'rgba(10,10,12,0.99)', border: '1px solid rgba(39,39,42,0.9)', borderRadius: 24, width: '100%', maxWidth: 520, padding: '28px 28px 24px', boxShadow: '0 64px 128px rgba(0,0,0,0.7), 0 0 0 1px rgba(109,40,217,0.08)', animation: 'card-in 0.28s cubic-bezier(0.34,1.56,0.64,1) both', maxHeight: '90vh', overflowY: 'auto' }}>

        {/* Glow edge */}
        <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: '60%', height: 1, background: 'linear-gradient(90deg,transparent,rgba(109,40,217,0.5),transparent)', borderRadius: 1 }} />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div style={{ width: 38, height: 38, borderRadius: 11, background: 'linear-gradient(135deg,#6d28d9,#3b0764)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 20px rgba(109,40,217,0.3)' }}>
              <img src="/logo.png" alt="ArcOps" style={{ width: 24, height: 24 }} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17, color: '#f4f4f5', letterSpacing: '-0.02em' }}>Connect Cloud Account</div>
              <div style={{ fontSize: 12, color: '#52525b', marginTop: 1 }}>Role-based · No keys stored</div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#52525b', display: 'flex', padding: 4, borderRadius: 8 }}>
            <X size={18} />
          </button>
        </div>

        {success ? (
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <CheckCircle2 size={52} style={{ color: '#c084fc', margin: '0 auto 14px' }} />
            <p style={{ color: '#f4f4f5', fontWeight: 700, fontSize: 18 }}>Account connected!</p>
            <p style={{ color: '#71717a', fontSize: 14, marginTop: 6 }}>Finguard is now monitoring your cloud spend.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

            {/* Provider Toggle Row (Theme switcher style) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 4px', borderBottom: '1px solid rgba(63,63,70,0.3)', paddingBottom: 14 }}>
              <span style={lbl}>Select Cloud Provider</span>
              
              <div
                onClick={() => { setProvider(p => p === 'aws' ? 'gcp' : 'aws'); setError(''); }}
                style={{
                  width: 114,
                  height: 38,
                  borderRadius: 19,
                  border: '1.5px solid rgba(63, 63, 70, 0.7)',
                  background: 'rgba(24, 24, 27, 0.5)',
                  position: 'relative',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: 2,
                  boxSizing: 'border-box',
                  userSelect: 'none',
                }}
              >
                {/* Sliding Active Pill Background */}
                <div
                  style={{
                    position: 'absolute',
                    top: 2,
                    left: provider === 'aws' ? 2 : 56,
                    width: 52,
                    height: 30,
                    borderRadius: 15,
                    background: provider === 'aws' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                    border: `1px solid ${provider === 'aws' ? 'rgba(99, 102, 241, 0.4)' : 'rgba(59, 130, 246, 0.4)'}`,
                    transition: 'left 0.25s cubic-bezier(0.4, 0, 0.2, 1), background-color 0.25s, border-color 0.25s',
                    boxSizing: 'border-box',
                  }}
                />

                {/* AWS Slot */}
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 2,
                    transition: 'all 0.25s',
                  }}
                >
                  <i
                    className="fab fa-aws"
                    style={{
                      fontSize: provider === 'aws' ? 20 : 15,
                      color: provider === 'aws' ? '#818cf8' : '#52525b',
                      transition: 'all 0.25s',
                    }}
                  />
                </div>

                {/* GCP Slot */}
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 2,
                    transition: 'all 0.25s',
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 128 128"
                    style={{
                      width: provider === 'gcp' ? 21 : 16,
                      height: provider === 'gcp' ? 21 : 16,
                      filter: provider === 'gcp' ? 'none' : 'grayscale(100%)',
                      opacity: provider === 'gcp' ? 1 : 0.45,
                      transition: 'all 0.25s',
                    }}
                  >
                    <path fill="#ea4535" d="M80.6 40.3h.4l-.2-.2 14-14v-.3c-11.8-10.4-28.1-14-43.2-9.5C36.5 20.8 24.9 32.8 20.7 48c.2-.1.5-.2.8-.2 5.2-3.4 11.4-5.4 17.9-5.4 2.2 0 4.3.2 6.4.6.1-.1.2-.1.3-.1 9-9.9 24.2-11.1 34.6-2.6h-.1z" />
                    <path fill="#557ebf" d="M108.1 47.8c-2.3-8.5-7.1-16.2-13.8-22.1L80 39.9c6 4.9 9.5 12.3 9.3 20v2.5c16.9 0 16.9 25.2 0 25.2H63.9v20h-.1l.1.2h25.4c14.6.1 27.5-9.3 31.8-23.1 4.3-13.8-1-28.8-13-36.9z" />
                    <path fill="#36a852" d="M39 107.9h26.3V87.7H39c-1.9 0-3.7-.4-5.4-1.1l-15.2 14.6v.2c6 4.3 13.2 6.6 20.7 6.6z" />
                    <path fill="#f9bc15" d="M40.2 41.9c-14.9.1-28.1 9.3-32.9 22.8-4.8 13.6 0 28.5 11.8 37.3l15.6-14.9c-8.6-3.7-10.6-14.5-4-20.8 6.6-6.4 17.8-4.4 21.7 3.8L68 55.2C61.4 46.9 51.1 42 40.2 42.1z" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Setup steps card */}
            {provider === 'aws' && (
              <div style={{ background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.18)', borderRadius: 14, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Setup Guide — AWS</div>
                {[
                  { n: '1', text: 'Create an IAM Role → paste the Principal ARN below as the trusted entity.' },
                  { n: '2', text: 'Attach PowerUserAccess, then create an inline policy using the Safety Shield JSON.' },
                  { n: '3', text: 'Copy your Role ARN + External ID and paste them in the fields below.' },
                ].map(s => (
                  <div key={s.n} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: '#6366f1', flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                    <span style={{ fontSize: 13, color: '#a1a1aa', lineHeight: 1.6 }}>{s.text}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4, borderTop: '1px solid rgba(99,102,241,0.12)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 11, color: '#71717a', fontWeight: 600 }}>Principal ARN</span>
                    <button onClick={() => copyText(ArcOpsAwsArn, setAwsCopied)} style={copyBtn(awsCopied, '#6366f1')}>
                      {awsCopied ? <><Check size={10} /> Copied</> : 'Copy'}
                    </button>
                  </div>
                  <div style={{ background: 'rgba(0,0,0,0.4)', padding: '8px 10px', borderRadius: 8, fontFamily: 'monospace', fontSize: 11, color: '#a1a1aa', wordBreak: 'break-all' }}>{ArcOpsAwsArn}</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                    <span style={{ fontSize: 11, color: '#71717a', fontWeight: 600 }}>No-Delete Safety Shield JSON</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => copyText(AWS_SAFETY_SHIELD_JSON, setAwsPolicyCopied)} style={copyBtn(awsPolicyCopied, '#6366f1')}>{awsPolicyCopied ? 'Copied!' : 'Copy'}</button>
                      <button onClick={() => downloadJSON(AWS_SAFETY_SHIELD_JSON, 'finguard-aws-safety-policy.json')} style={copyBtn(false, '#6366f1')}>Download</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {provider === 'gcp' && (
              <div style={{ background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.18)', borderRadius: 14, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Setup Guide — GCP</div>
                {[
                  { n: '1', text: 'IAM & Admin → Add Principal → paste Finguard SA below → grant Editor role.' },
                  { n: '2', text: 'Org users: open Cloud Shell and run the Safety Shield command. Personal/Gmail accounts: skip this step.' },
                  { n: '3', text: 'Enter your Project ID, Dataset ID, and Billing Account ID below.' },
                ].map(s => (
                  <div key={s.n} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: '#3b82f6', flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                    <span style={{ fontSize: 13, color: '#a1a1aa', lineHeight: 1.6 }}>{s.text}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4, borderTop: '1px solid rgba(59,130,246,0.12)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 11, color: '#71717a', fontWeight: 600 }}>Finguard Service Account</span>
                    <button onClick={() => copyText(ArcOpsGcpSA, setGcpCopied)} style={copyBtn(gcpCopied, '#3b82f6')}>
                      {gcpCopied ? <><Check size={10} /> Copied</> : 'Copy'}
                    </button>
                  </div>
                  <div style={{ background: 'rgba(0,0,0,0.4)', padding: '8px 10px', borderRadius: 8, fontFamily: 'monospace', fontSize: 11, color: '#a1a1aa', wordBreak: 'break-all' }}>{ArcOpsGcpSA}</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                    <span style={{ fontSize: 11, color: '#71717a', fontWeight: 600 }}>Safety Shield Command</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => copyText(GCP_SHELL_COMMAND, setGcpCommandCopied)} style={copyBtn(gcpCommandCopied, '#3b82f6')}>{gcpCommandCopied ? 'Copied!' : 'Copy'}</button>
                      <button onClick={() => downloadJSON(GCP_SAFETY_SHIELD_JSON, 'finguard-gcp-safety-policy.json')} style={copyBtn(false, '#3b82f6')}>Download</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Inputs */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={lbl}>Account Label</label>
                <input placeholder={provider === 'aws' ? 'e.g. Production-AWS' : 'e.g. Staging-GCP'} value={label} onChange={e => setLabel(e.target.value)} style={{ ...field, fontFamily: 'inherit', fontSize: 14 }} onFocus={e => (e.target.style.borderColor = 'rgba(139,92,246,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
              </div>

              {provider === 'aws' && (<>
                <div>
                  <label style={lbl}>Role ARN</label>
                  <input placeholder="arn:aws:iam::123456789012:role/ArcOps-BillingViewer" value={awsRoleArn} onChange={e => setAwsRoleArn(e.target.value)} style={field} onFocus={e => (e.target.style.borderColor = 'rgba(99,102,241,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={lbl}>External ID</label>
                    <input placeholder="A1B2C3D4-E5F6-7890" value={awsExternalId} onChange={e => setAwsExternalId(e.target.value)} style={field} onFocus={e => (e.target.style.borderColor = 'rgba(99,102,241,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
                  </div>
                  <div>
                    <label style={lbl}>Region</label>
                    <input placeholder="us-east-1" value={awsRegion} onChange={e => setAwsRegion(e.target.value)} style={field} onFocus={e => (e.target.style.borderColor = 'rgba(99,102,241,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
                  </div>
                </div>
              </>)}

              {provider === 'gcp' && (<>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={lbl}>Project ID</label>
                    <input placeholder="my-gcp-project" value={gcpProjectId} onChange={e => setGcpProjectId(e.target.value)} style={field} onFocus={e => (e.target.style.borderColor = 'rgba(59,130,246,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
                  </div>
                  <div>
                    <label style={lbl}>Dataset ID</label>
                    <input placeholder="billing_dataset" value={gcpDatasetId} onChange={e => setGcpDatasetId(e.target.value)} style={field} onFocus={e => (e.target.style.borderColor = 'rgba(59,130,246,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
                  </div>
                </div>
                <div>
                  <label style={lbl}>Billing Account ID</label>
                  <input placeholder="01AB23-CD4567-89EF01" value={gcpBillingAccountId} onChange={e => setGcpBillingAccountId(e.target.value)} style={field} onFocus={e => (e.target.style.borderColor = 'rgba(59,130,246,0.6)')} onBlur={e => (e.target.style.borderColor = 'rgba(63,63,70,0.6)')} />
                </div>
              </>)}
            </div>

            {/* Error */}
            {error && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 10, padding: '10px 14px', color: '#f87171', fontSize: 13 }}>
                <AlertTriangle size={14} /> {error}
              </div>
            )}

            {/* Submit */}
            <button
              onClick={handleSubmit} disabled={!canSubmit || loading}
              style={{ width: '100%', padding: '14px', borderRadius: 12, border: 'none', cursor: canSubmit && !loading ? 'pointer' : 'not-allowed', background: canSubmit && !loading ? 'linear-gradient(135deg,#6d28d9,#3b0764)' : 'rgba(63,63,70,0.3)', color: canSubmit && !loading ? '#ffffff' : '#52525b', fontWeight: 700, fontSize: 15, fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: canSubmit && !loading ? '0 0 24px rgba(109,40,217,0.3)' : 'none', transition: 'all 0.2s' }}
            >
              {loading ? <Loader2 size={17} style={{ animation: 'spin 1s linear infinite' }} /> : <Cloud size={17} />}
              {loading ? 'Connecting…' : 'Connect Account'}
            </button>

            {/* Security footnote */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, justifyContent: 'center' }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', flexShrink: 0 }} />
              <span style={{ fontSize: 12, color: '#3f3f46' }}>We never store cloud keys — role-based access only</span>
            </div>

          </div>
        )}
      </div>
    </div>
  );
};
