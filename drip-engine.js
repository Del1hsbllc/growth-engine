// drip-engine.js
require('dotenv').config();
const axios = require('axios');

// Test-mode toggle
const TEST_MODE  = process.env.TEST_MODE === 'true';
let testRuns     = 0;

// QQtube config
const QQ_KEY      = process.env.QQTUBE_API_KEY;
const QQ_URL      = process.env.QQTUBE_URL;
const QQ_SERVICE  = process.env.QQTUBE_SERVICE_ID;
const QQ_SUB_ID   = process.env.QQTUBE_SUBMISSION_ID;
const QQ_ENDPOINT = 'https://www.qqtube.com/v1-api';

// Batch size & polling interval
const BATCH_SIZE    = parseInt(process.env.QQTUBE_QUANTITY, 10) || 500;
const CHECK_INTERVAL = parseInt(process.env.CHECK_INTERVAL_MS, 10) || 60_000;

let intervalId;

async function addMicroBatch() {
  const params = new URLSearchParams({
    api_key:    QQ_KEY,
    action:     'add',
    url:        QQ_URL,
    quantity:   BATCH_SIZE,
    id_service: QQ_SERVICE
  });

  console.log('🛠 Adding batch:', BATCH_SIZE, 'views');
  try {
    const res = await axios.post(QQ_ENDPOINT, params);
    const data = res.data;
    if (data.status === 'success') {
      console.log('✅ Batch added successfully:', data);
    } else {
      const duplicate = Array.isArray(data.messages) && data.messages.some(m => m.id === 828);
      if (duplicate) {
        console.log('⚠️ Duplicate submission—already in system, skipping add.');
      } else {
        console.error('❌ QQtube add returned error:', data.messages);
      }
    }
  } catch (err) {
    console.error('❌ Network/Axios error:', err.message);
  }
}

async function fetchStats() {
  const res = await axios.get(QQ_ENDPOINT, {
    params: {
      api_key:               QQ_KEY,
      action:                'stats',
      id_service_submission: QQ_SUB_ID
    }
  });
  return res.data;
}

async function checkAndDrip() {
  console.log('\n⏱ Checking stats…');

  let stats;
  if (TEST_MODE && ++testRuns === 1) {
    // simulate partial delivery on first run in test mode
    stats = { sent_count: BATCH_SIZE / 2, wanted_count: BATCH_SIZE, status: { name: 'In Progress' } };
    console.log('🚧 [TEST MODE] Mocked stats:', stats);
  } else {
    try {
      stats = await fetchStats();
      console.log('📊 Stats:', {
        sent:   stats.sent_count,
        wanted: stats.wanted_count,
        status: stats.status.name
      });
    } catch (err) {
      console.error('❌ Stats error:', err.response?.data || err.message);
      return;
    }
  }

  if (stats.sent_count < stats.wanted_count) {
    await addMicroBatch();
  } else {
    console.log('🎉 Target reached! Stopping scheduler.');
    clearInterval(intervalId);
  }
}

async function getCurrentStats() {
  return fetchStats();
}

// Expose API
module.exports = {
  addMicroBatch,
  startDripLoop: () => {
    checkAndDrip();
    intervalId = setInterval(checkAndDrip, CHECK_INTERVAL);
  },
  getCurrentStats
};

// Only auto-start when this file is run directly
if (require.main === module) {
  (async () => {
    await checkAndDrip();
    intervalId = setInterval(checkAndDrip, CHECK_INTERVAL);
  })();
}
