// test.js
require('dotenv').config();
const { handleNewMedia } = require('./orchestrator');

handleNewMedia({
  ig_id:     'TEST_IG',
  media_id:  'TEST_MEDIA',
  permalink: 'https://example.com'
})
.catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
