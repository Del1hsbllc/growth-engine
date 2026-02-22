// scripts/refresh-qq-services.js
require('dotenv').config();
const axios = require('axios');
const fs    = require('fs');
const path  = require('path');

async function refresh() {
  const apiKey = process.env.QQTUBE_API_KEY;
  if (!apiKey) {
    console.error('❌ Missing QQTUBE_API_KEY in .env');
    process.exit(1);
  }

  const url = process.env.QQTUBE_API_URL || 'https://www.qqtube.com/v1-api';
  console.log(`⏳ Fetching QQTube services from ${url}?action=services`);

  let resp;
  try {
    resp = await axios.get(url, { params: { api_key: apiKey, action: 'services' } });
  } catch (err) {
    console.error('❌ HTTP error fetching services:', err.response?.status, err.message);
    process.exit(1);
  }

  const body = resp.data;

  // normalize into { services: [...] }
  let servicesArray;
  if (Array.isArray(body)) {
    servicesArray = body;
  } else if (Array.isArray(body.services)) {
    servicesArray = body.services;
  } else {
    console.error(
      '❌ Unexpected QQTube response format; root keys:',
      Object.keys(body)
    );
    process.exit(1);
  }

  const out = {
    lastRefreshed: new Date().toISOString(),
    services: servicesArray
  };

  const dest = path.resolve(__dirname, '../services/qq-services.json');
  fs.writeFileSync(dest, JSON.stringify(out, null, 2));
  console.log(`✅ Wrote ${out.services.length} services to ${dest}`);
}

refresh();
