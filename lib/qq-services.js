const { fetchLiveServices } = require('./http-client');
const path = require('path');
const fs = require('fs-extra');

let servicesCache = [];
let lastRefresh = 0;
const SERVICES_PATH = path.resolve(__dirname, '../services/qq-services.json');
const GEO_ALIASES = {
  'united states': [
    'us', 'usa', 'united states', 'america', 
    'u.s.', 'united states of america', 'global'
  ],
  'global': ['international']
};

function matchGeo(serviceGeo, targetGeo) {
  const target = targetGeo.toLowerCase().trim();
  const service = String(serviceGeo).toLowerCase().trim();
  const aliases = GEO_ALIASES[target] || [];
  if (aliases.includes(service)) return true;
  return service === target;
}

function top3ByType(type, geo = 'Global') {
  return servicesCache
    .filter(service => {
      try {
        return service.capabilities.includes(type) &&
               matchGeo(service.geo, geo) &&
               service.status === 'active' &&
               service.prices?.[0]?.price;
      } catch (e) {
        console.error(`⚠️ Error processing service ${service.id_service}:`, e);
        return false;
      }
    })
    .sort((a, b) => {
      const aPrice = a.prices?.[0]?.price || Infinity;
      const bPrice = b.prices?.[0]?.price || Infinity;
      return aPrice - bPrice;
    })
    .slice(0, 3);
}

function getGeoDistribution() {
  const distribution = new Map();
  servicesCache.forEach(service => {
    try {
      const geoKey = service.geo?.toLowerCase() || 'unknown';
      const count = distribution.get(geoKey) || 0;
      distribution.set(geoKey, count + 1);
    } catch (e) {
      console.error(`⚠️ Error processing service ${service.id_service} for geo distribution:`, e);
    }
  });
  return Object.fromEntries([
    ...distribution.entries()
  ].sort((a, b) => b[1] - a[1]));
}

function getServiceGeo(service) {
  const rawGeo = (service.geo || 'global').toLowerCase().trim();
  if (GEO_ALIASES['united states'].includes(rawGeo)) {
    return 'united states';
  }
  return rawGeo === 'global' ? 'global' : 'other';
}

function isValidRating(service) {
  return Number(service.rating || 0) >= 4.0;
}

function isValidSpeed(service) {
  return Number(service.speed_score || 0) >= 1000;
}

async function serviceHealthCheck() {
  return {
    totalServices: servicesCache.length,
    activeServices: servicesCache.filter(s => s.status === 'active').length,
    geoDistribution: getGeoDistribution(),
    avgRating: servicesCache.reduce((sum, s) => sum + s.rating, 0) / servicesCache.length,
    lastRefresh: new Date(lastRefresh).toISOString()
  };
}

async function refreshServices() {
  try {
    await fs.ensureDir(path.dirname(SERVICES_PATH));

    if (!await fs.pathExists(SERVICES_PATH)) {
      await fs.writeJson(SERVICES_PATH, { services: [] });
    }

    if (Date.now() - lastRefresh > 300_000 || servicesCache.length === 0) {
      let liveServices = [];
      try {
        liveServices = await fetchLiveServices();
      } catch (liveErr) {
        console.warn('⚠️ Live service fetch failed:', liveErr.message);
      }

      const localJson = await fs.readJson(SERVICES_PATH).catch(() => ({ services: [] }));
      if (!localJson.services || !Array.isArray(localJson.services)) {
        await fs.writeJson(SERVICES_PATH, { services: [] });
        localJson.services = [];
      }

      servicesCache = [...liveServices, ...localJson.services]
        .filter((s, i, arr) =>
          arr.findIndex(x => x.id_service === s.id_service) === i
        )
        .map(validateServiceStructure);

      servicesCache = Array.isArray(servicesCache) ? servicesCache : [];
      lastRefresh = Date.now();

      // ── DEBUG: show us the first mapped price structure ──
      if (servicesCache.length > 0 && servicesCache[0].prices.length > 0) {
        console.log(
          '🔍 [qq-services] sample mapped price:',
          servicesCache[0].prices[0]
        );
      }
    }

  } catch (e) {
    console.error('❌ Service refresh error:', e.message);
    servicesCache = await loadLocalServicesFallback();
  }

  return servicesCache;
}

// In lib/qq-services.js, replace the entire validateServiceStructure, fallback loader, and filterValidServices block with:

/**
 * Extracts supported metrics from a service’s public name.
 */
function extractCapabilities(service) {
  const name = (service.public_name || '').toLowerCase();
  const caps = [];
  if (name.includes('view'))    caps.push('views');
  if (name.includes('like'))    caps.push('likes');
  if (name.includes('comment')) caps.push('comments');
  if (name.includes('save'))    caps.push('saves');
  if (name.includes('share'))   caps.push('shares');
  if (name.includes('follow'))  caps.push('followers');
  return caps.length ? [...new Set(caps)] : ['views'];
}

/**
 * Ensure each service object has the right fields,
 * pulling amount_minimum and amount_increment from the top level.
 */
function validateServiceStructure(service) {
  if (!service.id_service) {
    console.warn(`⚠️ Service missing ID: ${JSON.stringify(service)}`);
    service.id_service = Date.now();
  }

  return {
    id_service:   service.id_service,
    public_name:  service.public_name || 'Unnamed Service',
    platforms:    [String(service.platform || '').toLowerCase()],
    status:       service.status || 'active',
    geo:          service.geo   || 'global',
    rating:       Number(service.rating)     || 0,
    speed_score:  Number(service.speed_score) || 0,
    capabilities: extractCapabilities(service),
    prices: (service.prices || []).map(p => ({
      // price-per-unit
      price:     Number(p.price)               || 0,
      // per-price minimum (fallback to service.amount_minimum)
      min:       Number(p.minimum)             || Number(service.amount_minimum) || 0,
      // increments always come from the service’s top-level amount_increment
      increment: Number(service.amount_increment) || 1
    }))
  };
}

async function loadLocalServicesFallback() {
  try {
    const localJson = await fs.readJson(SERVICES_PATH);
    return (localJson.services || []).map(validateServiceStructure);
  } catch (e) {
    console.error('❌ Fallback load failed:', e.message);
    return [];
  }
}

function filterValidServices(services = [], platform, geo) {
  const targetPlatform = platform.toLowerCase();
  const targetGeo      = geo.toLowerCase();
  return services.filter(s => {
    return  s.platforms?.includes(targetPlatform)
         && s.status === 'active'
         && matchGeo(s.geo, targetGeo)
         && isValidRating(s)
         && isValidSpeed(s);
  });
}

module.exports = {
  refreshServices,
  filterValidServices,
  top3ByType,
  getGeoDistribution,
  getServiceGeo,
  isValidRating,
  isValidSpeed,
  serviceHealthCheck
};

// ONLY run the test harness when this file is run directly:
if (require.main === module) {
  refreshServices()
    .then(all => {
      console.log(
        '✅ [qq-services] first mapped price:',
        all[0].prices[0]
      );
      process.exit(0);
    })
    .catch(err => {
      console.error('❌ [qq-services] test harness failed:', err);
      process.exit(1);
    });
}



