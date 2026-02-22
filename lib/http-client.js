// lib/http-client.js
const axios = require('axios');

/**
 * Fetch all live services from your API.
 * Must return an array of services matching your local catalog schema.
 */
async function fetchLiveServices() {
  // Adjust this URL to your real endpoint
  const resp = await axios.get('https://www.qqtube.com/services');
  // assume API returns { services: [...] }
  return resp.data.services || [];
}

module.exports = { fetchLiveServices };
