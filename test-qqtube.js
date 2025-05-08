// test-qqtube.js
require('dotenv').config();
const axios = require('axios');

const apiKey     = process.env.QQTUBE_API_KEY;
const targetUrl  = process.env.QQTUBE_URL;
const serviceId  = process.env.QQTUBE_SERVICE_ID;
const quantity   = process.env.QQTUBE_QUANTITY;
const endpoint   = 'https://www.qqtube.com/v1-api';

async function addMicroBatch() {
  const params = new URLSearchParams({
    api_key:     apiKey,
    action:      'add',
    url:         targetUrl,
    quantity:    quantity,
    id_service:  serviceId
  });

  console.log('🚀 QQtube request params:', Object.fromEntries(params));

  try {
    const res = await axios.post(endpoint, params);
    console.log('✅ QQtube response:', res.data);
  } catch (err) {
    console.error('❌ QQtube error:', err.response?.data || err.message);
  }
}

addMicroBatch();
