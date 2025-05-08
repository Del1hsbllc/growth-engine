// qq-client.js
require('dotenv').config();
const axios = require('axios');

const QQ_ENDPOINT = 'https://www.qqtube.com/v1-api';
const QQ_KEY      = process.env.QQTUBE_API_KEY;
const QQ_URL      = process.env.QQTUBE_URL;
const QQ_SERVICE  = process.env.QQTUBE_SERVICE_ID;

async function addSubmission(quantity) {
  const params = new URLSearchParams({
    api_key:    QQ_KEY,
    action:     'add',
    url:        QQ_URL,
    quantity:   quantity,
    id_service: QQ_SERVICE
  });
  const res = await axios.post(QQ_ENDPOINT, params);
  return res.data;
}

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