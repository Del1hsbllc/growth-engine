// lib/api-client.js
const axios = require('axios');

module.exports = {
  get: (url, opts) => axios.get(url, opts),
  post: (url, body, opts) => axios.post(url, body, opts),
  // …any wrappers you need…
};
