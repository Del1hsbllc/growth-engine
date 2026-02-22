// scripts/fetch-qq-services.js
require('dotenv').config();
const axios = require('axios');
const fs = require('fs-extra');
const path = require('path');

async function fetchServices() {
  // Replace with your real QQTube services endpoint + auth
  const url = process.env.QQTUBE_SERVICES_URL;
  const token = process.env.QQTUBE_API_TOKEN;

  const resp = await axios.get(url, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const catalog = {
    lastRefreshed: new Date().toISOString(),
    services: resp.data.services
  };

  await fs.writeJson(path.resolve(__dirname, '../services/qq-services.json'), catalog, { spaces: 2 });
  console.log('✅ Refreshed qq-services.json');
}

fetchServices().catch(err => {
  console.error('❌ Failed to refresh services catalog:', err.message);
  process.exit(1);
});
