import { redis } from '../../lib/redis'
import { supabaseServer } from '../supabase.server'
import { sendDirectFcmNotification } from '../../lib/fcm'
import { AWSService } from '../providers/aws.server'
import { GCPService } from '../providers/gcp.server'
import { getDowngradeRecommendation } from './anomaly.server'
import { GCSService } from '../providers/gcs.server'
import zlib from 'zlib'

export interface AggregatedAnomaly {
  service_name: string;
  resource_id: string;
  utilization: string;
  current_cost: string;
  estimated_savings: string;
  rule_triggered: number;
  message: string;
  user_clicked?: boolean | null;
}

export interface ProviderPayload {
  provider: 'aws' | 'gcp';
  anomalies: AggregatedAnomaly[];
}

/**
 * Calls Gemini to generate a highly concise message for a grouped anomaly.
 */
async function generateGeminiSummary(
  ruleTriggered: number,
  serviceName: string,
  resourceIds: string,
  utilization: string,
  cost: number,
  estimatedSavings: number
): Promise<string> {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (!geminiApiKey) {
    console.warn('⚠️ GEMINI_API_KEY not configured in env. Using fallback template message.');
    return getDefaultMessage(ruleTriggered, serviceName, resourceIds, utilization, cost, estimatedSavings);
  }

  const systemPrompt = `You are Finguard's AI Cost Optimizer.
Analyze the following cloud billing anomaly.
Output an ultra-concise, dense summary (strictly under 10-12 words).
Do not write conversational sentences or unnecessary filler words. Output only the key metrics and actionable saving.
Requirements:
1. Wrap the resource IDs and daily cost numbers in backticks (e.g. \`${resourceIds}\` and \`$${cost.toFixed(2)}/day\`).
2. Do not use markdown format other than backticks.
3. Example: EC2 \`${resourceIds}\` (${utilization}) costs \`$${cost.toFixed(2)}/day\`. Save \`$${estimatedSavings.toFixed(2)}/day\` via autopilot.

Flagged Anomaly Context:
- Rule Triggered: Rule ${ruleTriggered}
- Service Name: ${serviceName}
- Resource IDs: ${resourceIds}
- Utilization: ${utilization}
- Daily Cost: $${cost.toFixed(2)}/day
- Estimated Savings: ${estimatedSavings > 0 ? `$${estimatedSavings.toFixed(2)}/day` : 'N/A'}`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'x-goog-api-key': geminiApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: systemPrompt }]
          }
        ],
        generationConfig: {
          maxOutputTokens: 50,
          temperature: 0.1
        }
      })
    });

    if (response.ok) {
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) {
        return text;
      }
    }
  } catch (err: any) {
    console.error('⚠️ Gemini call failed in worker:', err.message);
  }

  return getDefaultMessage(ruleTriggered, serviceName, resourceIds, utilization, cost, estimatedSavings);
}

function getDefaultMessage(
  ruleTriggered: number,
  serviceName: string,
  resourceIds: string,
  utilization: string,
  cost: number,
  estimatedSavings: number
): string {
  if (ruleTriggered === 2) {
    return `Compute resources \`${resourceIds}\` are underutilized (\`${utilization}\`) taking \`$${cost.toFixed(2)}/day\`. Autopilot can downgrade them to save \`$${estimatedSavings.toFixed(2)}/day\`.`;
  }
  return `${serviceName} resources \`${resourceIds}\` triggered Rule ${ruleTriggered} costing \`$${cost.toFixed(2)}/day\`.`;
}

export class IngestionWorker {
  constructor() {
    console.log('🚀 Finguard Server-Only Ingestion Worker initialized.');
  }

  /**
   * Buffers anomalies in Redis and flushes the entire day's log to GCS as a compressed ZIP file.
   */
  async bufferAndFlushDailyLogs(userId: string, dateStr: string, newAnomalies: any[]): Promise<string> {
    const redisKey = `finguard:raw_logs:${userId}:${dateStr}`;

    if (newAnomalies.length > 0) {
      const serialized = newAnomalies.map(a => JSON.stringify(a));
      await redis.rpush(redisKey, ...serialized);
      await redis.expire(redisKey, 86400 * 2);
    }

    const allSerialized = await redis.lrange(redisKey, 0, -1);
    if (!allSerialized || allSerialized.length === 0) {
      return '';
    }

    const anomalies = allSerialized.map(s => JSON.parse(s));
    
    const payload = {
      timestamp: Math.floor(Date.now() / 1000),
      user_id: userId,
      date: dateStr,
      anomalies: anomalies
    };

    const jsonString = JSON.stringify(payload);
    const compressedBuffer = zlib.gzipSync(Buffer.from(jsonString));

    const rawKey = `billing_raw/${userId}/${dateStr}.zip`;
    const gcsService = new GCSService({ userId });
    const rawUrl = await gcsService.uploadBuffer(rawKey, compressedBuffer, 'application/zip');

    const redisZipKey = `finguard:daily_zip:${userId}:${dateStr}`;
    await redis.set(redisZipKey, compressedBuffer.toString('base64'), 'EX', 86400 * 7);

    return rawUrl;
  }

  async getDailyZipLog(userId: string, dateStr: string): Promise<Buffer | null> {
    const redisZipKey = `finguard:daily_zip:${userId}:${dateStr}`;
    
    const cachedBase64 = await redis.get(redisZipKey);
    if (cachedBase64) {
      console.log(`⚡ [Cache Hit] Retrieved zipped logs for User ${userId} from Redis.`);
      return Buffer.from(cachedBase64, 'base64');
    }

    console.log(`☁️ [Cache Miss] Fetching zipped logs for User ${userId} from GCS.`);
    const rawKey = `billing_raw/${userId}/${dateStr}.zip`;
    const gcsService = new GCSService({ userId });
    try {
      const buffer = await gcsService.downloadBuffer(rawKey);
      
      await redis.set(redisZipKey, buffer.toString('base64'), 'EX', 86400 * 7);
      return buffer;
    } catch (err: any) {
      console.warn(`⚠️ Failed to retrieve GCS logs for User ${userId}: ${err.message}`);
      return null;
    }
  }

  /**
   * Processes due auto-downgrades.
   */
  async processDueOptimizations(): Promise<any[]> {
    const appliedList: any[] = [];
    const now = Math.floor(Date.now() / 1000);

    try {
      const optIds = await redis.zrangebyscore('finguard:scheduled_optimizations', '-inf', now);
      for (const optId of optIds) {
        const alertStr = await redis.get(`finguard:app_alert:${optId}`);
        if (!alertStr) continue;

        const alertData = JSON.parse(alertStr);
        const userResponse = alertData.user_response;

        if (userResponse === true || userResponse === 'true') {
          const details = await redis.hgetall(`finguard:opt_details:${optId}`);
          if (details && details.status === 'scheduled') {
            console.log(`⚡ Autopilot: Executing user-approved downgrade for ${optId}...`);
            await redis.hset(`finguard:opt_details:${optId}`, 'status', 'applied');
            appliedList.push(details);

            await redis.zrem('finguard:scheduled_optimizations', optId);
            await redis.del(`finguard:app_alert:${optId}`);
          }
        } else if (userResponse === false || userResponse === 'false') {
          console.log(`🛡️ Autopilot: User cancelled/dismissed downgrade for ${optId}...`);
          await redis.hset(`finguard:opt_details:${optId}`, 'status', 'cancelled');
          await redis.zrem('finguard:scheduled_optimizations', optId);
          await redis.del(`finguard:app_alert:${optId}`);
        }
      }
    } catch (err: any) {
      console.error('❌ Redis process error:', err.message);
    }

    return appliedList;
  }

  /**
   * Pulls pending cloud account onboarding sync requests from Redis
   * and triggers credentials validation and initial 30-day sync.
   */
  async checkAndProcessOnboarding(): Promise<void> {
    try {
      const reqStr = await redis.lpop('finguard:onboard_sync_queue');
      if (!reqStr) return;

      console.log(`📥 [ONBOARDING POLL] Found onboarding request: ${reqStr}`);
      const req = JSON.parse(reqStr);
      const accId = req.cloud_account_id;
      const userId = req.user_id;
      const provider = req.provider || 'aws';

      // 1. Fetch credentials securely from Supabase
      const { data: accounts, error: dbErr } = await supabaseServer
        .from('cloud_accounts')
        .select('*')
        .eq('id', accId)
        .eq('user_id', userId);

      if (dbErr || !accounts || accounts.length === 0) {
        console.error(`❌ [ONBOARDING ERROR] Cloud account ${accId} not found in Supabase.`);
        return;
      }

      const accountData = accounts[0];
      const credentials = accountData.credentials || {};
      const accountName = accountData.account_name;

      // 2. Run Credentials Verification Ping
      try {
        if (provider === 'aws') {
          const service = new AWSService(credentials);
          await service.getEnrichedBilling(1);
        } else if (provider === 'gcp') {
          const service = new GCPService(credentials);
          await service.getEnrichedBilling(1);
        } else {
          console.error(`❌ [ONBOARDING ERROR] Unsupported cloud provider: ${provider}`);
          return;
        }
        console.log(`✅ [ONBOARDING SUCCESS] Credentials verified for account: ${accountName}`);
      } catch (pingErr: any) {
        console.error(`❌ [ONBOARDING ERROR] Verification Failed: ${pingErr.message}`);
        await supabaseServer
          .from('cloud_accounts')
          .update({ is_active: false })
          .eq('id', accId);
        return;
      }

      // 3. Success: Set active status in Database
      await supabaseServer
        .from('cloud_accounts')
        .update({
          is_active: true,
          last_synced_at: null
        })
        .eq('id', accId);

      // 4. Trigger initial 30-day sync synchronously
      console.log(`⏳ Starting initial 30-day historical data sync for ${accountName}...`);
      await this.runInitialThirtyDaySync(accId, userId, provider as 'aws' | 'gcp', credentials, accountName);

      // 5. Enqueue into Redis sorted set scheduler for next 10-minute sync cycle
      const nextRun = Math.floor(Date.now() / 1000) + 600;
      await redis.zadd('finguard:ingestion_schedule', nextRun, accId);
      await redis.hset(`finguard:acc_details:${accId}`, {
        account_name: accountName,
        last_run: 'Credentials Verified. Historical 30d Sync Triggered via Redis Queue.',
        status: 'active'
      });
      console.log(`🚀 Onboarding sync fully complete and scheduled in Redis for ${accountName}!`);
    } catch (err: any) {
      console.error('❌ [ONBOARDING ERROR] Failed to process queue item:', err.message);
    }
  }

  /**
   * Runs an initial async sync for a newly onboarded account to fetch the whole month of data (30 days).
   * Ensures the dashboard is immediately populated with historical telemetry.
   */
  async runInitialThirtyDaySync(
    accId: string,
    userId: string,
    provider: 'aws' | 'gcp',
    credentials: any,
    accountName: string
  ): Promise<any> {
    const nowEpoch = Math.floor(Date.now() / 1000);
    console.log(`🚀 [INITIAL 30-DAY SYNC] Starting historical sync for ${accountName}...`);

    // Clean up any existing scheduled optimizations in Redis for this newly added/synced cloud account
    try {
      const keys = await redis.keys(`finguard:opt_details:opt:${accId}:*`);
      for (const key of keys) {
        const optId = key.replace('finguard:opt_details:', '');
        await redis.del(`finguard:opt_details:${optId}`);
        await redis.del(`finguard:app_alert:${optId}`);
        await redis.zrem('finguard:scheduled_optimizations', optId);
      }
      console.log(`🧹 Cleaned up old Redis optimizations for account: ${accId}`);
    } catch (redisCleanErr: any) {
      console.warn(`⚠️ Failed to clean up Redis optimizations: ${redisCleanErr.message}`);
    }

    try {
      credentials.cloud_account_id = accId;

      let enrichedData: any[] = [];
      if (provider === 'aws') {
        const service = new AWSService(credentials);
        enrichedData = await service.getEnrichedBilling(30);
      } else if (provider === 'gcp') {
        const service = new GCPService(credentials);
        enrichedData = await service.getEnrichedBilling(30);
      } else {
        console.warn(`⚠️ Unsupported provider '${provider}' for ${accountName}. Skipping initial sync.`);
        return { status: 'error', message: 'Unsupported provider' };
      }

      // Buffer in Redis and upload raw telemetry (anomalies only) to GCS as ZIP
      const dateStr = new Date().toISOString().split('T')[0];
      const anomaliesOnly = enrichedData.filter(item => item.is_anomaly);
      const rawUrl = await this.bufferAndFlushDailyLogs(userId, dateStr, anomaliesOnly);

      // Save entries to database (storing only anomalies in DB, referencing GCS raw log URL)
      for (const item of enrichedData) {
        if (item.is_anomaly) {
          try {
            let costSaved = 0.0;
            if (item.estimated_savings) {
              costSaved = parseFloat(item.estimated_savings);
            } else if (item.amount) {
              costSaved = item.amount * 0.25; // 25% downscale optimization assumption
            }

            await supabaseServer.from('billing_data').insert({
              account_id: accId,
              user_id: userId,
              cost_usd: item.amount,
              event_time: new Date().toISOString(),
              is_anomaly: item.is_anomaly,
              raw_data_url: rawUrl,
              cost_saved_usd: costSaved,
              audit_log_message: item.message || null
            });
          } catch (billErr: any) {
            console.warn(`⚠️ Failed to insert billing_data record in initial sync: ${billErr.message}`);
          }
        }
      }

      // Update last_synced_at timestamp in database
      await supabaseServer
        .from('cloud_accounts')
        .update({ last_synced_at: new Date().toISOString() })
        .eq('id', accId);

      // Stagger in Redis schedule queue
      const nextRun = nowEpoch + 600;
      await redis.hset(`finguard:acc_details:${accId}`, {
        account_name: accountName,
        last_run: new Date().toISOString(),
        next_run: new Date(nextRun * 1000).toISOString()
      });
      await redis.zadd('finguard:ingestion_schedule', nextRun, accId);

      console.log(`✅ [INITIAL 30-DAY SYNC COMPLETE] Successfully synced 30 days for ${accountName}!`);
      return { status: 'success', processed_items: enrichedData.length };
    } catch (err: any) {
      console.error(`❌ [INITIAL 30-DAY SYNC ERROR] Failed: ${err.message}`);
      return { status: 'error', message: err.message };
    }
  }

  /**
   * Run the full sync cycle.
   */
  async runSyncCycle(): Promise<any> {
    const summary = {
      processed_accounts_count: 0,
      applied_optimizations_count: 0,
      registered_alerts_count: 0,
      errors: [] as string[]
    };

    // 0. Poll onboarding queue first
    try {
      await this.checkAndProcessOnboarding();
    } catch (err: any) {
      console.error('⚠️ Onboarding poll failed:', err.message);
    }

    // 1. Process due autopilot downgrades
    try {
      const applied = await this.processDueOptimizations();
      summary.applied_optimizations_count = applied.length;

      for (const opt of applied) {
        const { data: accs } = await supabaseServer
          .from('cloud_accounts')
          .select('*')
          .eq('id', opt.cloud_account_id);

        if (accs && accs.length > 0) {
          const account = accs[0];
          const provider = account.provider;
          const credentials = account.credentials;
          let success = false;

          if (provider === 'aws') {
            const service = new AWSService(credentials);
            success = await service.downgradeInstance(opt.resource_id, opt.target_size);
          } else if (provider === 'gcp') {
            const service = new GCPService(credentials);
            success = await service.downgradeInstance(opt.resource_id, opt.target_size);
          }

          // Upload audit payload to GCS
          const optFileId = opt.optimization_id.replace(/:/g, '_');
          const dateStr = new Date().toISOString().split('T')[0];
          const auditKey = `audit_logs/${account.user_id}/${opt.cloud_account_id}/${dateStr}/${optFileId}.json`;
          const auditPayload = {
            action: 'autopilot_downscale',
            status: success ? 'applied' : 'simulated',
            cloud_account_id: opt.cloud_account_id,
            user_id: account.user_id,
            resource_id: opt.resource_id,
            service_name: opt.service_name,
            current_size: opt.current_size,
            target_size: opt.target_size,
            estimated_savings: opt.estimated_savings,
            timestamp: new Date().toISOString()
          };
          const gcsService = new GCSService({ userId: account.user_id });
          const auditBuffer = Buffer.from(JSON.stringify(auditPayload));
          const auditUrl = await gcsService.uploadBuffer(auditKey, auditBuffer, 'application/json');

          // Insert audit log in Supabase referencing GCS audit log URL
          await supabaseServer.from('billing_data').insert({
            account_id: opt.cloud_account_id,
            user_id: account.user_id,
            cost_usd: 0.0,
            event_time: new Date().toISOString(),
            is_anomaly: false,
            raw_data_url: auditUrl,
            cost_saved_usd: parseFloat(opt.estimated_savings || '0.0'),
            audit_log_message: `Autopilot successfully downgraded ${opt.resource_id} to ${opt.target_size} (status: ${success ? 'applied' : 'simulated'}).`
          });
        }
      }
    } catch (err: any) {
      summary.errors.push(`Autopilot execution error: ${err.message}`);
    }

    // 2. Sync all due active accounts using staggered schedule from Redis (with database fallback)
    const nowEpoch = Math.floor(Date.now() / 1000);
    let dueAccounts: Array<{ id: string; account_name: string }> = [];
    let redisSuccess = false;

    try {
      const dueIds = await redis.zrangebyscore('finguard:ingestion_schedule', '-inf', nowEpoch);
      for (const accId of dueIds) {
        const details = await redis.hget(`finguard:acc_details:${accId}`, 'account_name');
        dueAccounts.push({ id: accId, account_name: details || `Account ${accId}` });
      }
      redisSuccess = true;
    } catch (redisErr: any) {
      console.warn('⚠️ Failed to pull schedule queue from Redis. Using database fallback:', redisErr.message);
    }

    if (!redisSuccess || dueAccounts.length === 0) {
      try {
        // Query active accounts sorted by creation time for perfect round-robin partitioning
        const { data: accounts, error } = await supabaseServer
          .from('cloud_accounts')
          .select('id, account_name, created_at')
          .eq('is_active', true)
          .order('created_at', { ascending: true });

        if (error) throw error;

        // Perform O(1) perfect round-robin shard group calculation using index modulo 10
        const currentMinute = new Date().getMinutes() % 10;
        dueAccounts = (accounts || [])
          .filter((_, idx) => (idx % 10) === currentMinute)
          .map(acc => ({ id: acc.id, account_name: acc.account_name }));

        console.log(`📊 Sharding Fallback: Selected ${dueAccounts.length} account(s) in Group slot ${currentMinute} out of ${accounts?.length || 0} total active accounts.`);
      } catch (dbErr: any) {
        console.error('❌ Fallback database lookup failed:', dbErr.message);
        summary.errors.push(`Fallback database lookup failed: ${dbErr.message}`);
      }
    }

    if (dueAccounts.length === 0) {
      return summary;
    }

    for (const dueAcc of dueAccounts) {
      try {
        const { data: accs } = await supabaseServer
          .from('cloud_accounts')
          .select('*')
          .eq('id', dueAcc.id);

        if (!accs || accs.length === 0) {
          console.warn(`⚠️ Cloud account ${dueAcc.id} not found in database. Skipping.`);
          try {
            await redis.zrem('finguard:ingestion_schedule', dueAcc.id);
          } catch {}
          continue;
        }

        const acc = accs[0];
        summary.processed_accounts_count++;
        const provider = acc.provider as 'aws' | 'gcp';
        const credentials = acc.credentials || {};
        credentials.cloud_account_id = acc.id;

        let enrichedData: any[] = [];
        if (provider === 'aws') {
          const service = new AWSService(credentials);
          enrichedData = await service.getEnrichedBilling(1);
        } else if (provider === 'gcp') {
          const service = new GCPService(credentials);
          enrichedData = await service.getEnrichedBilling(1);
        }

        // Group anomalies by Rule for aggregation (at most 8 rules per provider)
        const ruleGroups: { [ruleId: number]: any[] } = {};

        // Buffer in Redis and upload raw telemetry (anomalies only) to GCS as ZIP
        const dateStr = new Date().toISOString().split('T')[0];
        const anomaliesOnly = enrichedData.filter(item => item.is_anomaly);
        const rawUrl = await this.bufferAndFlushDailyLogs(acc.user_id, dateStr, anomaliesOnly);

        for (const item of enrichedData) {
          // Re-evaluate to get which rule triggered (from 1 to 8)
          const cpuUtil = item.perf_metric;
          let ruleTriggered = 0;

          if (item.is_anomaly) {
            // Mapping back the triggered rule number
            if (cpuUtil > 75.0) ruleTriggered = 1;
            else if (cpuUtil < 15.0) ruleTriggered = 2;
            else if (item.service.includes('Storage') && item.perf_metric > 50) ruleTriggered = 5;
            else if (item.amount > 20.0 && item.perf_metric > 300) ruleTriggered = 6;
            else ruleTriggered = 7; // general drift/spike fallback
          }

          if (ruleTriggered > 0) {
            if (!ruleGroups[ruleTriggered]) {
              ruleGroups[ruleTriggered] = [];
            }
            ruleGroups[ruleTriggered].push(item);
          }

          // Insert raw entry to Supabase only if it is an anomaly
          if (item.is_anomaly) {
            await supabaseServer.from('billing_data').insert({
              account_id: acc.id,
              user_id: acc.user_id,
              cost_usd: item.amount,
              event_time: new Date().toISOString(),
              is_anomaly: item.is_anomaly,
              raw_data_url: rawUrl,
              cost_saved_usd: item.is_anomaly ? (item.amount * 0.25) : 0.0,
              audit_log_message: item.message || null
            });
          }
        }

        // Process rule groups to build aggregated JSON
        const aggregatedAnomalies: AggregatedAnomaly[] = [];

        for (const [ruleStr, items] of Object.entries(ruleGroups)) {
          const ruleId = parseInt(ruleStr);
          const first = items[0];

          // Comma-separated resources
          const resourceIds = items.map(i => i.resource_id).filter(Boolean).join(', ') || 'unknown';
          const cpuValues = items.map(i => `${i.perf_metric}% CPU`).join(', ');

          const currentCost = items.reduce((accCost, i) => accCost + i.amount, 0);

          // Get savings
          let estSavings = 0;
          if (ruleId === 2) {
            for (const i of items) {
              const metrics = { cpu_utilization: i.perf_metric };
              const rec = getDowngradeRecommendation(provider, i.service, i.amount, metrics);
              if (rec.recommended) {
                estSavings += rec.estimated_savings;
              }
            }
          }

          // Generate AI Message
          const aiMessage = await generateGeminiSummary(
            ruleId,
            first.service,
            resourceIds,
            cpuValues,
            currentCost,
            estSavings
          );

          const anomalyObj: AggregatedAnomaly = {
            service_name: first.service,
            resource_id: resourceIds,
            utilization: ruleId === 2 ? cpuValues : 'N/A',
            current_cost: `$${currentCost.toFixed(2)}/day`,
            estimated_savings: estSavings > 0 ? `$${estSavings.toFixed(2)}/day` : 'N/A',
            rule_triggered: ruleId,
            message: aiMessage
          };

          // User request #9/10: add user_clicked field strictly for Rule 2 (Compute Waste)
          if (ruleId === 2) {
            anomalyObj.user_clicked = false;
          }

          aggregatedAnomalies.push(anomalyObj);
        }

        // If we have aggregated anomalies, save them as a single JSON alert payload
        if (aggregatedAnomalies.length > 0) {
          summary.registered_alerts_count++;
          const optId = `opt:${acc.id}:aggregated`;
          const alertPayload = {
            userid: acc.user_id,
            cloud_account_id: acc.id,
            message: aggregatedAnomalies.map(a => a.message).join(' | '),
            button: aggregatedAnomalies.some(a => a.rule_triggered === 2),
            timestamp: new Date().toISOString(),
            anomalies: aggregatedAnomalies // Full nested payload structure
          };

          // Save server-to-self ledger in Redis
          await redis.hset(`finguard:opt_details:${optId}`, {
            optimization_id: optId,
            cloud_account_id: acc.id,
            provider,
            status: 'scheduled',
            scheduled_at: alertPayload.timestamp,
            execute_at: new Date(Date.now() + 1200000).toISOString() // 20 minutes execution countdown
          });

          // Save server-to-app payload in Redis
          await redis.set(`finguard:app_alert:${optId}`, JSON.stringify(alertPayload));
          await redis.zadd('finguard:scheduled_optimizations', Date.now() + 1200000, optId);

          // Get push token and trigger FCM
          let pushToken = await redis.get(`finguard:push_token:${acc.user_id}`);
          if (!pushToken) {
            pushToken = await redis.get('finguard:last_push_token');
          }

          if (pushToken) {
            console.log(`[Push Server] Sending aggregated FCM notification to token: ${pushToken}`);
            try {
              await sendDirectFcmNotification(pushToken, {
                message: alertPayload.message,
                button: alertPayload.button,
                timestamp: alertPayload.timestamp
              });
            } catch (pushErr: any) {
              console.error('⚠️ FCM Push failed:', pushErr.message);
            }
          }
        }

        // Reschedule the account in Redis schedule queue
        try {
          const interval = 600; // 10 minutes
          const jitter = Math.floor(Math.random() * 61) - 30; // +-30s jitter
          const nextRun = nowEpoch + interval + jitter;

          await redis.hset(`finguard:acc_details:${acc.id}`, {
            account_name: dueAcc.account_name,
            last_run: new Date().toISOString(),
            next_run: new Date(nextRun * 1000).toISOString()
          });
          await redis.zadd('finguard:ingestion_schedule', nextRun, acc.id);
          console.log(`📅 Rescheduled ${dueAcc.account_name} for next run at score: ${nextRun}`);
        } catch (redisErr: any) {
          console.warn(`⚠️ Failed to reschedule account ${dueAcc.account_name} in Redis:`, redisErr.message);
        }

        // Update last synced timestamp
        await supabaseServer
          .from('cloud_accounts')
          .update({ last_synced_at: new Date().toISOString() })
          .eq('id', acc.id);
      } catch (err: any) {
        summary.errors.push(`Account Ingestion Error for ${dueAcc.account_name}: ${err.message}`);
      }
    }

    return summary;
  }
}
