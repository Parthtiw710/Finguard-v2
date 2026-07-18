export interface AnomalyMetrics {
  cloud_account_id?: string;
  resource_id?: string;
  instance_type?: string;
  cpu_utilization?: number;
  storage_utilization?: number;
  resource_allocation?: number;
  cost_growth_rate?: number;
  invocation_growth?: number;
  day_over_day_change?: number;
}

export interface AnomalyEvaluationResult {
  is_anomaly: boolean;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  button: boolean;
}

export interface DowngradeRecommendation {
  recommended: boolean;
  target_size: string;
  estimated_savings: number;
  reason: string;
  action_steps: string;
}

/**
 * Recommends a safe instance downgrade size based on utilization.
 */
export function getDowngradeRecommendation(
  provider: 'aws' | 'gcp',
  serviceName: string,
  currentCost: number,
  metrics: AnomalyMetrics
): DowngradeRecommendation {
  const cpuUtil = metrics.cpu_utilization;

  if (cpuUtil === undefined || cpuUtil === null || cpuUtil >= 15.0) {
    return {
      recommended: false,
      target_size: 'current',
      estimated_savings: 0.0,
      reason: 'Resource utilization is within normal/optimal operating parameters.',
      action_steps: 'No action required.'
    };
  }

  // --- AWS Downsizing Chain ---
  if (provider === 'aws' && (serviceName.includes('EC2') || serviceName.includes('RDS') || serviceName.includes('Elastic Compute Cloud') || serviceName.includes('Relational Database'))) {
    if (cpuUtil < 5.0) {
      const savings = currentCost * 0.75;
      return {
        recommended: true,
        target_size: 't3.medium (or 2 steps down)',
        estimated_savings: Math.round(savings * 100) / 100,
        reason: `Extreme idle waste detected. ${serviceName} is running at ${cpuUtil}% CPU. Downsizing 2 steps will safely reduce cost by 75% without compromising stability.`,
        action_steps: 'Go to EC2 Console -> Select Instance -> Instance State: Stop -> Change Instance Type -> select t3.medium -> Start.'
      };
    } else {
      const savings = currentCost * 0.50;
      return {
        recommended: true,
        target_size: 't3.large (or 1 step down)',
        estimated_savings: Math.round(savings * 100) / 100,
        reason: `Under-utilized compute detected. ${serviceName} is running at ${cpuUtil}% CPU. Downsizing 1 step will save 50% on cost while maintaining ample performance headroom.`,
        action_steps: 'Go to EC2 Console -> Select Instance -> Instance State: Stop -> Change Instance Type -> select t3.large -> Start.'
      };
    }
  }

  // --- GCP Downsizing Chain ---
  if (provider === 'gcp' && (serviceName.includes('Compute') || serviceName.includes('VM') || serviceName.includes('Compute Engine'))) {
    if (cpuUtil < 5.0) {
      const savings = currentCost * 0.75;
      return {
        recommended: true,
        target_size: 'e2-medium (or 2 steps down)',
        estimated_savings: Math.round(savings * 100) / 100,
        reason: `Extreme idle waste detected. ${serviceName} is running at ${cpuUtil}% CPU. Downsizing to a medium tier will yield 75% savings.`,
        action_steps: 'Go to Compute Engine -> Select VM -> Stop Instance -> Edit -> Change Machine Type to e2-medium -> Save & Start.'
      };
    } else {
      const savings = currentCost * 0.50;
      return {
        recommended: true,
        target_size: 'e2-standard-2 (or 1 step down)',
        estimated_savings: Math.round(savings * 100) / 100,
        reason: `Under-utilized VM detected. ${serviceName} is running at ${cpuUtil}% CPU. Downsizing to next smaller tier will save 50% on active compute cost.`,
        action_steps: 'Go to Compute Engine -> Select VM -> Stop Instance -> Edit -> Change Machine Type to e2-standard-2 -> Save & Start.'
      };
    }
  }

  return {
    recommended: false,
    target_size: 'current',
    estimated_savings: 0.0,
    reason: 'Resource type or metrics not eligible for automated sizing recommendations.',
    action_steps: 'No action required.'
  };
}

/**
 * Evaluates performance and cost against the 8 Golden Anomaly Rules.
 */
export function evaluateAnomalies(
  serviceName: string,
  cost: number,
  totalCost: number,
  metrics: AnomalyMetrics
): AnomalyEvaluationResult {
  let is_anomaly = false;
  let message = '';
  let severity: 'info' | 'warning' | 'critical' = 'info';
  let button = false;

  const cpuUtil = metrics.cpu_utilization;
  const dbStorageUtil = metrics.storage_utilization;
  const k8sPressure = metrics.resource_allocation;
  const bucketGrowth = metrics.cost_growth_rate;
  const serverlessGrowth = metrics.invocation_growth;
  const dodGrowth = metrics.day_over_day_change;

  // ─── RULE 1: COMPUTE CPU UTILIZATION (Performance Stress) ───
  if (cpuUtil !== undefined && cpuUtil !== null && cpuUtil > 75.0) {
    is_anomaly = true;
    severity = 'critical';
    message = `Compute CPU Stress: Resource is running at ${cpuUtil}% capacity (threshold: 75%).`;
    button = false;
  }
  // ─── RULE 2: COMPUTE CPU UTILIZATION (Idle Waste & Autopilot) ───
  else if (cpuUtil !== undefined && cpuUtil !== null && cpuUtil < 15.0) {
    const provider = (serviceName.includes('EC2') || serviceName.includes('RDS') || serviceName.includes('Elastic Compute') || serviceName.includes('Relational Database')) ? 'aws' : 'gcp';
    const rec = getDowngradeRecommendation(provider, serviceName, cost, metrics);

    if (cpuUtil < 5.0 && rec.recommended) {
      is_anomaly = true;
      severity = 'critical';
      message = `Compute resource \`${metrics.resource_id || 'i-unknown'}\` is running under extreme waste (CPU < ${cpuUtil}%). Autopilot will automatically downsize this resource to \`${rec.target_size}\` in 20 minutes to save \`$${rec.estimated_savings}/day\`.`;
      button = true;
    } else {
      is_anomaly = true;
      severity = 'warning';
      message = `Idle Resource Waste: Compute is running under ${cpuUtil}% utilization (threshold: 15%).`;
      if (rec.recommended) {
        message = `Compute is running under ${cpuUtil}% CPU. Recommended to downgrade to \`${rec.target_size}\` to save \`$${rec.estimated_savings}/day\`.`;
      }
      button = true;
    }
  }
  // ─── RULE 3: DATABASE STORAGE WARNING (User suggestion: > 90%) ───
  else if (dbStorageUtil !== undefined && dbStorageUtil !== null && dbStorageUtil > 90.0) {
    is_anomaly = true;
    severity = 'critical';
    message = `Database Disk Warning: Storage space utilization is at ${dbStorageUtil}% capacity (threshold: 90%).`;
    button = false;
  }
  // ─── RULE 4: KUBERNETES OVERLOADING (Resource Pressure) ───
  else if (k8sPressure !== undefined && k8sPressure !== null && k8sPressure > 95.0) {
    is_anomaly = true;
    severity = 'critical';
    message = `Kubernetes Memory/CPU Exhaustion: Pod request allocation is at ${k8sPressure}% of node capacity.`;
    button = false;
  }
  // ─── RULE 5: BUCKET STORAGE SURGES (S3 / GCS) ───
  else if (bucketGrowth !== undefined && bucketGrowth !== null && bucketGrowth > 50.0) {
    is_anomaly = true;
    severity = 'warning';
    message = `Storage Cost Surge: Bucket storage cost surged +${bucketGrowth}% in a 24h window.`;
    button = false;
  }
  // ─── RULE 6: SERVERLESS RUNAWAY LOOPS (Lambda / Cloud Run) ───
  else if ((serviceName.includes('Lambda') || serviceName.includes('Cloud Run')) && cost > 20.0 && serverlessGrowth !== undefined && serverlessGrowth !== null && serverlessGrowth > 300.0) {
    is_anomaly = true;
    severity = 'critical';
    message = `Serverless Runaway Loop: Function cost exceeded $20/day ($${cost}) with a +${serverlessGrowth}% invocation surge.`;
    button = false;
  }
  // ─── RULE 7: COST DOMINANCE & DRIFT (Percentage of Total Cost) ───
  else if (totalCost > 0 && cost > totalCost * 0.30 && cost > 5.0) {
    const pct = Math.floor((cost / totalCost) * 100);
    is_anomaly = true;
    severity = 'warning';
    message = `Financial Drift: ${serviceName} now accounts for ${pct}% of entire daily cloud spend.`;
    button = false;
  }
  // ─── RULE 8: PERCENT BILLING SPIKES (Day-over-day surge) ───
  else if (dodGrowth !== undefined && dodGrowth !== null && dodGrowth > 40.0) {
    is_anomaly = true;
    severity = 'critical';
    message = `Sudden Billing Spike: Cost increased by +${dodGrowth}% compared to previous day.`;
    button = false;
  }

  return {
    is_anomaly,
    severity,
    message,
    button
  };
}
