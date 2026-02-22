// scripts/test-chatgpt-env.js
require('dotenv').config();
const fs = require('fs-extra');
const OpenAI = require('openai');

console.log('fs-extra loaded?', typeof fs.readJson === 'function');
console.log('OpenAI key loaded?', !!process.env.OPENAI_API_KEY);

// instantiate client the new way
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// in v4 the “chat” namespace has the completions API
console.log(
  'OpenAI client ready?',
  typeof openai.chat.completions.create === 'function'
);
