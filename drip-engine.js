
require('dotenv').config();
const axios = require('axios');

// ── load service catalog so we can read each service’s min/inc rules ──
const { refreshServices } = require('./lib/qq-services');
let allServices = null;
async function loadServicesIfNeeded() {
  if (!allServices) {
    allServices = await refreshServices();
  }
}

// ── ENV VALIDATION ────────────────────────────────────────────────────────
[
  'QQTUBE_API_KEY',
  'QQTUBE_SERVICE_ID',
  'QQTUBE_URL'              // ← also ensure your URL is set in .env or assigned at runtime
].forEach(key => {
  if (!process.env[key]) {
    console.error(`❌ Missing ${key} in .env`);
    process.exit(1);
  }
});

// Test-mode toggle
const TEST_MODE      = process.env.TEST_MODE === 'true';
let testRuns         = 0;

// Module-level defaults
const QQ_KEY          = process.env.QQTUBE_API_KEY;
const QQ_URL          = process.env.QQTUBE_URL;
const DEFAULT_SERVICE = Number(process.env.QQTUBE_SERVICE_ID);
const QQ_ENDPOINT     = 'https://www.qqtube.com/v1-api';

// Batch size & polling interval
const DEFAULT_BATCH_SIZE = parseInt(process.env.QQTUBE_QUANTITY, 10) || 500;
const CHECK_INTERVAL     = parseInt(process.env.CHECK_INTERVAL_MS, 10) || 60_000;

let intervalId;

/**
 * Fetch stats for a given submission ID from QQtube.
 */
async function fetchStats(submissionId) {
  if (!submissionId) throw new Error('No submissionId provided to fetchStats');

  // In TEST_MODE, simulate one partial response:
  if (TEST_MODE && ++testRuns === 1) {
    const half = DEFAULT_BATCH_SIZE / 2;
    return {
      sent_count:   half,
      wanted_count: DEFAULT_BATCH_SIZE,
      status:       { name: 'In Progress' }
    };
  }

  const { data } = await axios.get(QQ_ENDPOINT, {
    params: {
      api_key:                 QQ_KEY,
      action:                  'stats',
      id_service_submission:   submissionId
    }
  });

  const sent = Number(data.current_count)   || 0;
  const want = Number(data.wanted_count)    || 0;
  let   name = data.status?.name || data.status;
  if (!name && sent >= want) name = 'Completed';

  return {
    sent_count:   sent,
    wanted_count: want,
    status:       { name }
  };
}

/**
 * Send a micro-batch to QQtube for a given service ID and quantity.
 */
async function addMicroBatch({
  serviceId = DEFAULT_SERVICE,
  quantity  = DEFAULT_BATCH_SIZE,
  url       = QQ_URL,
  phase     = 'unknown',
  metric    = 'unknown'
} = {}) {
  await loadServicesIfNeeded();

  const svc = allServices.find(s => s.id_service === Number(serviceId));
  const { min: minQty = 0, increment: inc = 1 } = (svc?.prices?.[0] || {});

  let toSend = Math.max(quantity, minQty);
  toSend     = Math.ceil(toSend / inc) * inc;

  console.log(
    `🔄 [${phase}:${metric}] Adjusted quantity from ${quantity} → ${toSend}` +
    ` (min=${minQty}, inc=${inc})`
  );

  const params = new URLSearchParams({
    api_key:    QQ_KEY,
    action:     'add',
    url,
    quantity:   toSend,
    id_service: serviceId
  });

  console.log(`🛠 [${phase}:${metric}] Adding batch: ${toSend} via service ${serviceId}`);
  try {
    const res  = await axios.post(QQ_ENDPOINT, params.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    const data = res.data;

    if (data.status === 'success') {
      console.log(`✅ [${phase}:${metric}] Batch added successfully:`, data);
    } else {
      const dup = Array.isArray(data.messages) &&
                  data.messages.some(m => m.id === 828);
      if (dup) {
        console.log(`⚠️ [${phase}:${metric}] Duplicate—already in system, skipping.`);
      } else {
        console.error(`❌ [${phase}:${metric}] QQtube error:`, data.messages);
      }
    }
    return data;
  } catch (err) {
    console.error(`❌ [${phase}:${metric}] Network error:`, err.message);
    throw err;
  }
}

/**
 * Poll QQtube stats, inject micro-batches if behind,
 * and stop once we hit the goal or exhaust attempts.
 */
async function checkAndDrip(submissionId) {
  console.log('\n⏱ Checking stats…');
  let stats;

  try {
    stats = await fetchStats(submissionId);
  } catch (err) {
    console.error(`❌ Stats fetch failed:`, err.message);
    clearInterval(intervalId);
    intervalId = null;
    return;
  }

  const { sent_count: sent, wanted_count: want, status: { name } } = stats;
  console.log('📊 Stats:', { sent, want, status: name });

  if (name === 'In Progress') {
    const gap = want - sent;
    if (gap > 0) {
      console.log(`⚠️ Behind by ${gap}, injecting exactly that many…`);
      await addMicroBatch({
        serviceId: DEFAULT_SERVICE,
        quantity:  gap,
        url:       QQ_URL,
        phase:     'monitor',
        metric:    'views'
      });
    } else {
      console.log('✅ Nothing to inject—already at target.');
    }

  } else if (name === 'Completed') {
    console.log('🏁 All views delivered—stopping monitor loop.');
    clearInterval(intervalId);
    intervalId = null;

  } else {
    console.error(`❌ Unexpected status "${name}"—aborting monitor.`);
    clearInterval(intervalId);
    intervalId = null;
  }
}
// … keep the rest of your fetchStats, startDripLoop, etc. unchanged …

// drip-engine.js

// Reserved for future monitor/inject flow
// eslint-disable-next-line no-unused-vars
async function _monitorAndInject(_submissionId) {
  if (process.env.TEST_MODE === 'true') {
    console.log('ℹ️ [drip-engine] TEST_MODE → skipping monitorAndInject.');
    return true;
  }
  // …rest of the existing logic…
}

/**
 * Returns current stats without side-effects.
 * @param {string} submissionId
 */
async function getCurrentStats(submissionId) {
  return fetchStats(submissionId);
}

/**
 * Starts a background loop that polls and drips.
 * @param {string} submissionId
 */
function startDripLoop(submissionId) {
  if (intervalId) return;  // already running
  checkAndDrip(submissionId);
  intervalId = setInterval(() => checkAndDrip(submissionId), CHECK_INTERVAL);
}
module.exports = {
  addMicroBatch,
  startDripLoop,
  getCurrentStats
};

// Auto-start if run directly (requires env SUBMISSION_ID)
if (require.main === module) {
  const subId = process.env.QQTUBE_SUBMISSION_ID;
  if (!subId) {
    console.error('❌ Missing QQTUBE_SUBMISSION_ID for standalone mode');
    process.exit(1);
  }
  startDripLoop(subId);
}
