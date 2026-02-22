// scripts/inspect-qq-services.js
const path = require('path');
const fs = require('fs-extra');

// Load services data
const raw = fs.readJsonSync(path.resolve(__dirname, '../services/qq-services.json'));
const services = Array.isArray(raw.services) ? raw.services : raw;

// Parse command line arguments
const args = {
  ids: getArgValue('--ids'),
  geo: getArgValue('--geo')?.replace(/"/g, ''),
  rating: parseFloat(getArgValue('--rating')) || 0,
  speed: parseInt(getArgValue('--speed')) || 0
};

function getArgValue(flag) {
  const arg = process.argv.find(a => a.startsWith(flag));
  return arg ? arg.split('=')[1] : null;
}

function getServiceGeo(service) {
  // Try dedicated geo field first
  if (service.geo) return service.geo;
  // Fallback to public_name parsing
  const geoMatch = service.public_name?.match(/Geo:\s*([\w\s]+)/i);
  return geoMatch ? geoMatch[1].trim() : 'Global';
}

function parseService(service) {
  return {
    id: service.id_service || service.id,
    name: service.public_name,
    geo: getServiceGeo(service),
    rating: parseFloat(service.rating) || 0,
    speed: parseInt(service.speed_score) || 0,
    price: service.prices?.[0]?.price || '??',
    minOrder: service.prices?.[0]?.minimum || '??'
  };
}

console.log(`Loaded ${services.length} services`);

// Filter services based on criteria
const filteredServices = services
  .map(parseService)
  .filter(s => {
    const geoMatch = args.geo ? 
      s.geo.toLowerCase() === args.geo.toLowerCase() : true;
    const ratingMatch = s.rating >= args.rating;
    const speedMatch = s.speed >= args.speed;
    return geoMatch && ratingMatch && speedMatch;
  });

if (args.ids) {
  console.log('\n🔍 Checking specified service IDs:');
  args.ids.split(',').map(Number).forEach(id => {
    const service = services.find(s => 
      (s.id_service === id) || (s.id === id)
    );
    console.log(service ? `✅ ID ${id}: Exists` : `❌ ID ${id}: Not found`);
  });
} else if (args.geo || args.rating || args.speed) {
  console.log(`\n🔍 Filtering services (geo: ${args.geo || 'any'}, rating >= ${args.rating}, speed >= ${args.speed}/day)`);
  console.log(`Found ${filteredServices.length} matching services:\n`);
  
  filteredServices.forEach(s => {
    console.log(
      `[ID ${s.id}] ${s.name}\n` +
      `📍 Geo: ${s.geo.padEnd(15)} ⭐ Rating: ${s.rating.toFixed(1)}\n` +
      `🚀 Speed: ${s.speed.toLocaleString()}/day  💵 Price: $${s.price} per ${s.minOrder}\n`
    );
  });
} else {
  console.log('\nFirst 5 services:');
  services.slice(0, 5).forEach(s => {
    const parsed = parseService(s);
    console.log(
      `• ${parsed.name}\n` +
      `  ID: ${parsed.id} | 📍 ${parsed.geo} | ⭐ ${parsed.rating} | 🚀 ${parsed.speed}/day\n` +
      `  💵 $${parsed.price} per ${parsed.minOrder}\n`
    );
  });
}

process.exit(0);