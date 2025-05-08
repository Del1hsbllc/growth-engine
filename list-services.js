// list-services.js
require('dotenv').config();
const axios = require('axios');

const apiKey   = process.env.QQTUBE_API_KEY;
const endpoint = 'https://www.qqtube.com/v1-api';

async function listServices() {
  try {
    const res = await axios.get(endpoint, {
      params: { api_key: apiKey, action: 'services' }
    });
    console.log('🚀 Active services:\n', res.data);
  } catch (err) {
    console.error('❌ Error listing services:', err.response?.data || err.message);
  }
}

listServices();
