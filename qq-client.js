// qq-client.js
require('dotenv').config();
const axios = require('axios');

const QQ_ENDPOINT = 'https://www.qqtube.com/v1-api';
const QQ_KEY      = process.env.QQTUBE_API_KEY;
/**
 * Submit an order to QQ-tube
 * @param {{ serviceId: number, quantity: number, url: string }} opts
 * @returns {Promise<Object>} API response data
 */
async function addSubmission({ serviceId, quantity, url }) {
  const params = new URLSearchParams({
    api_key:    QQ_KEY,
    action:     'add',
    url:        url,
    quantity:   String(quantity),
    id_service: String(serviceId)
  });
  const res = await axios.post(QQ_ENDPOINT, params);
  return res.data;
}

/**
 * Retrieve stats for a given submission
 * @param {number|string} submissionId
 * @returns {Promise<Object>} API response data
 */
async function getStats(submissionId) {
  const res = await axios.get(QQ_ENDPOINT, {
    params: {
      api_key:               QQ_KEY,
      action:                'stats',
      id_service_submission: submissionId
    }
  });
  return res.data;
}

module.exports = { addSubmission, getStats };
