const { refreshServices, filterValidServices } = require('./lib/qq-services');

async function testServices() {
  try {
    console.log('🟢 Starting service test...');
    
    const services = await refreshServices();
    
    // Basic sanity checks
    if (!services.length) {
      throw new Error('No services loaded - check data sources');
    }
    
    console.log('\n📦 Sample service:', services[0]);
    
    const validServices = filterValidServices(
      services,
      'instagram',
      'United States'
    );
    
    console.log('\n🔎 Filter Results:');
    console.log(`Total Services: ${services.length}`);
    console.log(`Valid Services: ${validServices.length}`);
    
    if (validServices.length > 0) {
      console.log('\n✅ Valid Services Found:');
      validServices.forEach(s => console.log(`- ${s.public_name} (ID: ${s.id_service})`));
    } else {
      console.log('\n❌ No Valid Services Found');
      console.log('Possible issues:');
      console.log('- No active services in US region');
      console.log('- Rating/speed thresholds too strict');
      console.log('- Geo matching failures');
    }
    
  } catch (error) {
    console.error('🔴 Test Failed:', error.message);
    process.exit(1);
  }
}

testServices();