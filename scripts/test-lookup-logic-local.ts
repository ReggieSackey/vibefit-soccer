/**
 * Test the lookup logic locally with mock data
 */

// Simulate the data structure we're seeing
const mockProfile = {
  metrics: {
    per90: {
      additional: {
        tackles: 1.91,
        interceptions: 0.96,
        clearances: 4.72,
        blocks: 1.02,
        progressive_passes: 1.79,
        errors: 0.13,
        goals: 0,
        assists: 0,
      },
      assists: 0,
      goals: 0,
    }
  }
};

// Simulate the extraction logic
function extractPer90Stats(profile: any): Record<string, number> | undefined {
  const per90Obj = profile.metrics?.per90;
  let per90Stats: Record<string, number> | undefined;
  
  // Extract the 'additional' object which contains all the per90 stats
  if (per90Obj && typeof per90Obj === 'object') {
    // Check if 'additional' exists and is an object with stats
    const additional = (per90Obj as any).additional;
    if (additional && typeof additional === 'object' && !Array.isArray(additional)) {
      const additionalKeys = Object.keys(additional);
      if (additionalKeys.length > 0) {
        per90Stats = additional as Record<string, number>;
        console.log(`✅ Extracted ${additionalKeys.length} stats from additional`);
      }
    }
  }
  
  return per90Stats;
}

// Test the lookup function
function getStatAliases(canonicalKey: string): string[] {
  const aliasMap: Record<string, string[]> = {
    'tackles_per90': ['tackles'],
    'interceptions_per90': ['interceptions'],
    'clearances_per90': ['clearances'],
    'blocks_per90': ['blocks', 'blocked_shots'],
    'prog_passes_per90': ['progressive_passes', 'prog_passes'],
  };
  return aliasMap[canonicalKey] || [];
}

function getPlayerStat(player: Record<string, number>, canonicalKey: string): number {
  // Try exact match first
  if (player[canonicalKey] !== undefined && Number.isFinite(player[canonicalKey])) {
    return player[canonicalKey];
  }
  
  // Try known aliases
  const aliases = getStatAliases(canonicalKey);
  for (const alias of aliases) {
    const value = player[alias];
    if (value !== undefined && Number.isFinite(value)) {
      return value;
    }
  }
  
  // Pattern-based fallback
  if (canonicalKey.endsWith('_per90')) {
    const baseKey = canonicalKey.replace('_per90', '');
    const value = player[baseKey];
    if (value !== undefined && Number.isFinite(value)) {
      return value;
    }
  }
  
  return 0;
}

// Test
console.log('🧪 Testing extraction and lookup logic\n');

const extracted = extractPer90Stats(mockProfile);
if (!extracted) {
  console.error('❌ Failed to extract stats');
  process.exit(1);
}

console.log(`📊 Extracted stats: ${Object.keys(extracted).length} keys`);
console.log(`   Sample keys: ${Object.keys(extracted).slice(0, 5).join(', ')}\n`);

// Test lookups
const testKeys = [
  'tackles_per90',
  'interceptions_per90',
  'clearances_per90',
  'blocks_per90',
  'prog_passes_per90',
];

console.log('🔍 Testing stat lookups:');
for (const key of testKeys) {
  const value = getPlayerStat(extracted, key);
  const aliases = getStatAliases(key);
  const found = value !== 0;
  console.log(`   ${key}:`);
  console.log(`     Aliases: ${aliases.join(', ')}`);
  console.log(`     Value: ${value.toFixed(3)} ${found ? '✅' : '❌'}`);
}

console.log('\n✅ Local test complete!');







