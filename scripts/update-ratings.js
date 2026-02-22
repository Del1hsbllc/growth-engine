// scripts/update-ratings.js
require('dotenv').config();
const fs = require('fs-extra');
const axios = require('axios');
const path = require('path');

async function updateRatings() {
  try {
    const { data } = await axios.get('https://api.qqtube.com/v1/services', {
      params: { api_key: process.env.QQTUBE_API_KEY }
    });

    const localPath = path.resolve(__dirname, '../services/qq-services.json');
    const localData = await fs.readJson(localPath);
    
    const updatedServices = localData.services.map(localSvc => {
      const liveData = data.services.find(s => s.id_service === localSvc.id_service);
      return liveData ? { 
        ...localSvc,
        rating: liveData.rating,
        speed_score: liveData.speed 
      } : localSvc;
    });

    await fs.writeJson(localPath, { services: updatedServices }, { spaces: 2 });
    console.log('✅ Updated ratings for', updatedServices.length, 'services');
  } catch (err) {
    console.error('❌ Rating update failed:', err.message);
  }
}

updateRatings();