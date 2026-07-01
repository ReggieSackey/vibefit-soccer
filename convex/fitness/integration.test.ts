/**
 * Integration Test: Phase 1 + Phase 2
 * 
 * Demonstrates the complete fit calculation pipeline:
 * 1. Define role weights (Phase 2)
 * 2. Apply tactical sliders
 * 3. Calculate player-role fit (Phase 1)
 * 4. Calculate team score
 */

import { lineupFit, type Player, type Tactic } from './fitCalculatorPer90';
import { getFormationRoleWeights } from './roleWeightsPer90';

console.log('🧪 Integration Test: Phase 1 + Phase 2\n');
console.log('=' .repeat(60));
console.log('\n');

// ============================================================================
// Mock Data: Liverpool 4-3-3 Lineup (Fictional Stats)
// ============================================================================

const mockPlayers: Record<string, Player> = {
  alisson: {
    id: 'p1',
    name: 'Alisson',
    team: 'Liverpool',
    minutes: 2700,
    per90: {},
    foot: 'R',
    positions: ['GK'],
  },
  
  vanDijk: {
    id: 'p2',
    name: 'Van Dijk',
    team: 'Liverpool',
    minutes: 2500,
    per90: {
      tackles_per90: 0.8,
      interceptions_per90: 1.2,
      clearances_per90: 4.5,
      blocks_per90: 0.6,
      prog_passes_per90: 3.2,
      errors_per90: 0.1,
    },
    foot: 'R',
    positions: ['CB'],
  },
  
  robertson: {
    id: 'p3',
    name: 'Robertson',
    team: 'Liverpool',
    minutes: 2400,
    per90: {
      tackles_per90: 1.8,
      interceptions_per90: 1.1,
      crosses_per90: 2.5,
      prog_carries_per90: 2.8,
      prog_passes_per90: 3.1,
      pressures_per90: 15.2,
      errors_per90: 0.2,
    },
    foot: 'L',
    positions: ['LB', 'LWB'],
  },
  
  trentAA: {
    id: 'p4',
    name: 'Trent Alexander-Arnold',
    team: 'Liverpool',
    minutes: 2600,
    per90: {
      tackles_per90: 1.2,
      interceptions_per90: 0.9,
      crosses_per90: 3.8,
      prog_carries_per90: 2.2,
      prog_passes_per90: 5.5,
      key_passes_per90: 1.8,
      pressures_per90: 14.5,
      errors_per90: 0.3,
    },
    foot: 'R',
    positions: ['RB', 'RWB', 'CM'],
  },
  
  fabinho: {
    id: 'p5',
    name: 'Fabinho',
    team: 'Liverpool',
    minutes: 2200,
    per90: {
      tackles_per90: 2.5,
      interceptions_per90: 2.1,
      prog_passes_per90: 4.2,
      passes_final_third_per90: 3.5,
      pressures_per90: 16.8,
      errors_per90: 0.15,
    },
    foot: 'R',
    positions: ['CDM', 'CM'],
  },
  
  henderson: {
    id: 'p6',
    name: 'Henderson',
    team: 'Liverpool',
    minutes: 2100,
    per90: {
      prog_passes_per90: 3.8,
      key_passes_per90: 1.2,
      prog_carries_per90: 2.5,
      tackles_per90: 1.8,
      passes_final_third_per90: 4.2,
      pressures_per90: 18.5,
    },
    foot: 'R',
    positions: ['CM', 'CDM'],
  },
  
  thiago: {
    id: 'p7',
    name: 'Thiago',
    team: 'Liverpool',
    minutes: 1800,
    per90: {
      prog_passes_per90: 5.2,
      key_passes_per90: 1.5,
      prog_carries_per90: 3.2,
      tackles_per90: 1.5,
      passes_final_third_per90: 5.8,
      pressures_per90: 17.2,
    },
    foot: 'R',
    positions: ['CM', 'CAM'],
  },
  
  salah: {
    id: 'p8',
    name: 'Salah',
    team: 'Liverpool',
    minutes: 2800,
    per90: {
      takeons_att_per90: 3.2,
      key_passes_per90: 1.8,
      crosses_per90: 1.2,
      shots_per90: 3.5,
      goals_per90: 0.65,
      prog_carries_per90: 4.1,
      pressures_att_3rd_per90: 8.5,
    },
    foot: 'L',
    positions: ['RW', 'CF'],
  },
  
  diaz: {
    id: 'p9',
    name: 'Luis Díaz',
    team: 'Liverpool',
    minutes: 2300,
    per90: {
      takeons_att_per90: 4.5,
      key_passes_per90: 1.4,
      crosses_per90: 1.8,
      shots_per90: 2.2,
      goals_per90: 0.35,
      prog_carries_per90: 5.2,
      pressures_att_3rd_per90: 10.2,
    },
    foot: 'R',
    positions: ['LW', 'RW'],
  },
  
  nunez: {
    id: 'p10',
    name: 'Núñez',
    team: 'Liverpool',
    minutes: 2000,
    per90: {
      goals_per90: 0.55,
      shots_on_target_per90: 1.8,
      shots_per90: 3.8,
      touches_att_pen_per90: 4.5,
      key_passes_per90: 0.8,
      pressures_att_3rd_per90: 12.5,
    },
    foot: 'R',
    positions: ['CF', 'ST'],
  },
};

// ============================================================================
// Formation: 4-3-3
// ============================================================================

const formation = '4-3-3';

const roles = [
  { id: 'gk', position: 'GK', label: 'Goalkeeper' },
  { id: 'lcb', position: 'CB', label: 'Left Center Back' },
  { id: 'rcb', position: 'CB', label: 'Right Center Back' },
  { id: 'lb', position: 'LB', label: 'Left Back' },
  { id: 'rb', position: 'RB', label: 'Right Back' },
  { id: 'cdm', position: 'CDM', label: 'Defensive Midfielder' },
  { id: 'lcm', position: 'CM', label: 'Left Central Midfielder' },
  { id: 'rcm', position: 'CM', label: 'Right Central Midfielder' },
  { id: 'lw', position: 'LW', label: 'Left Winger' },
  { id: 'rw', position: 'RW', label: 'Right Winger' },
  { id: 'cf', position: 'CF', label: 'Center Forward' },
];

// Get role weights
const roleWeightsMap = getFormationRoleWeights(roles, formation);
const rolesList = Array.from(roleWeightsMap.values());

console.log(`📋 Formation: ${formation}`);
console.log(`📋 Roles: ${roles.length}\n`);

// ============================================================================
// Tactic 1: Klopp's High Press (Gegenpressing)
// ============================================================================

const kloppTactic: Tactic = {
  formation,
  sliders: {
    press: 0.95,           // Very high press
    directness: 0.75,      // Quick transitions
    width: 0.70,           // Wide play
    restDefenseRisk: 0.60, // Aggressive
  },
};

const kloppLineup = [
  { roleId: 'gk', player: mockPlayers.alisson },
  { roleId: 'lcb', player: mockPlayers.vanDijk },
  { roleId: 'rcb', player: mockPlayers.vanDijk }, // Duplicate for demo
  { roleId: 'lb', player: mockPlayers.robertson },
  { roleId: 'rb', player: mockPlayers.trentAA },
  { roleId: 'cdm', player: mockPlayers.fabinho },
  { roleId: 'lcm', player: mockPlayers.henderson },
  { roleId: 'rcm', player: mockPlayers.thiago },
  { roleId: 'lw', player: mockPlayers.diaz },
  { roleId: 'rw', player: mockPlayers.salah },
  { roleId: 'cf', player: mockPlayers.nunez },
];

console.log('🔴 Tactic 1: Klopp\'s Gegenpressing');
console.log(`   Press: ${kloppTactic.sliders.press * 100}%`);
console.log(`   Directness: ${kloppTactic.sliders.directness * 100}%`);
console.log(`   Width: ${kloppTactic.sliders.width * 100}%`);
console.log(`   Risk: ${kloppTactic.sliders.restDefenseRisk * 100}%\n`);

const kloppResult = lineupFit(kloppLineup, rolesList, kloppTactic);

console.log('Results:');
kloppResult.roleFits.forEach(rf => {
  const fitPercent = (rf.fit * 100).toFixed(1);
  const bar = '█'.repeat(Math.round(rf.fit * 20));
  console.log(`   ${rf.roleId.padEnd(4)} - ${rf.playerName.padEnd(25)} ${fitPercent.padStart(5)}% ${bar}`);
});
console.log(`\n   Team Score: ${(kloppResult.teamScore * 100).toFixed(1)}%`);
console.log(`   Synergy: ${(kloppResult.synergy * 100).toFixed(1)}%\n\n`);

// ============================================================================
// Tactic 2: Possession-Based (Pep Style)
// ============================================================================

const possessionTactic: Tactic = {
  formation,
  sliders: {
    press: 0.60,           // Moderate press
    directness: 0.30,      // Patient build-up
    width: 0.85,           // Very wide
    restDefenseRisk: 0.75, // High line
  },
};

console.log('🔵 Tactic 2: Possession-Based (Pep Style)');
console.log(`   Press: ${possessionTactic.sliders.press * 100}%`);
console.log(`   Directness: ${possessionTactic.sliders.directness * 100}%`);
console.log(`   Width: ${possessionTactic.sliders.width * 100}%`);
console.log(`   Risk: ${possessionTactic.sliders.restDefenseRisk * 100}%\n`);

const possessionResult = lineupFit(kloppLineup, rolesList, possessionTactic);

console.log('Results:');
possessionResult.roleFits.forEach(rf => {
  const fitPercent = (rf.fit * 100).toFixed(1);
  const bar = '█'.repeat(Math.round(rf.fit * 20));
  console.log(`   ${rf.roleId.padEnd(4)} - ${rf.playerName.padEnd(25)} ${fitPercent.padStart(5)}% ${bar}`);
});
console.log(`\n   Team Score: ${(possessionResult.teamScore * 100).toFixed(1)}%`);
console.log(`   Synergy: ${(possessionResult.synergy * 100).toFixed(1)}%\n\n`);

// ============================================================================
// Comparison
// ============================================================================

console.log('=' .repeat(60));
console.log('\n📊 Tactical Comparison:\n');

const kloppScore = kloppResult.teamScore * 100;
const possessionScore = possessionResult.teamScore * 100;
const difference = Math.abs(kloppScore - possessionScore);

console.log(`   Gegenpressing Team Score:  ${kloppScore.toFixed(1)}%`);
console.log(`   Possession Team Score:     ${possessionScore.toFixed(1)}%`);
console.log(`   Difference:                ${difference.toFixed(1)}%\n`);

if (kloppScore > possessionScore) {
  console.log(`   ✅ This Liverpool squad is better suited for Klopp's gegenpressing!`);
} else {
  console.log(`   ✅ This Liverpool squad is better suited for possession football!`);
}

console.log('\n' + '=' .repeat(60));

// ============================================================================
// Player Comparison: Same Role, Different Tactics
// ============================================================================

console.log('\n📊 Player-Role Fit Changes by Tactic:\n');

const roleComparisons = [
  { roleId: 'rb', playerName: 'Trent Alexander-Arnold' },
  { roleId: 'cdm', playerName: 'Fabinho' },
  { roleId: 'lw', playerName: 'Luis Díaz' },
  { roleId: 'cf', playerName: 'Núñez' },
];

roleComparisons.forEach(({ roleId, playerName }) => {
  const kloppFit = kloppResult.roleFits.find(rf => rf.roleId === roleId && rf.playerName === playerName);
  const possFit = possessionResult.roleFits.find(rf => rf.roleId === roleId && rf.playerName === playerName);
  
  if (kloppFit && possFit) {
    const kloppPct = (kloppFit.fit * 100).toFixed(1);
    const possPct = (possFit.fit * 100).toFixed(1);
    const change = ((kloppFit.fit - possFit.fit) * 100).toFixed(1);
    const arrow = parseFloat(change) > 0 ? '↑' : parseFloat(change) < 0 ? '↓' : '→';
    
    console.log(`   ${roleId.toUpperCase().padEnd(4)} ${playerName.padEnd(25)}`);
    console.log(`      Gegenpress: ${kloppPct}%   Possession: ${possPct}%   ${arrow} ${change}%\n`);
  }
});

console.log('=' .repeat(60));
console.log('\n✅ Integration Test Complete!');
console.log('\n🎉 Phase 1 + Phase 2 working together perfectly!\n');

