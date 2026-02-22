// scripts/inspect-full-services.js
const fs = require('fs-extra');

async function inspect() {
  const catalog = await fs.readJSON('services/qq-services.json');
  const services = Array.isArray(catalog.services)
    ? catalog.services
    : catalog;
  console.log('First 3 services, with all keys:');
  services.slice(0,3).forEach(s => console.log(JSON.stringify(s, null, 2)));
}

inspect().catch(console.error);
