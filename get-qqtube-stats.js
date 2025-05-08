// get-qqtube-stats.js
require('dotenv').config();
const axios = require('axios');

const apiKey     = process.env.QQTUBE_API_KEY;
const submission = process.env.QQTUBE_SUBMISSION_ID;  // set this next!
const endpoint   = 'https://www.qqtube.com/v1-api';

async function fetchStats() {
  const params = {
    api_key:               apiKey,
    action:                'stats',
    id_service_submission: submission
  };

  console.log('🚀 Fetching stats with params:', params);

  try {
    const res = await axios.get(endpoint, { params });
    console.log('✅ QQtube stats response:', res.data);
  } catch (err) {
    console.error('❌ Error fetching stats:', err.response?.data || err.message);
  }
}

fetchStats();
