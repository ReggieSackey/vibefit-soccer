/**
 * Quick test to check if FBRef rate limit has expired
 * Run this periodically to see when we can resume imports
 */

import axios from 'axios';

async function testRateLimit() {
  const testUrl = 'https://fbref.com/en/comps/9/Premier-League-Stats';
  
  console.log('🔍 Testing FBRef rate limit status...\n');
  console.log(`URL: ${testUrl}\n`);
  
  try {
    const response = await axios.get(testUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
      timeout: 30000,
    });
    
    if (response.status === 200) {
      console.log('✅ SUCCESS! We are UNBLOCKED!\n');
      console.log('Response status:', response.status);
      console.log('Content length:', response.data.length, 'bytes\n');
      console.log('🎉 You can now run Script 6 again!');
      return true;
    }
  } catch (error: any) {
    if (error.response?.status === 429) {
      console.log('❌ STILL BLOCKED (HTTP 429)\n');
      console.log('⏰ Try again in 30-60 minutes');
      return false;
    } else {
      console.log('⚠️  Error:', error.message);
      console.log('   This might not be a rate limit issue');
      return false;
    }
  }
}

testRateLimit();

