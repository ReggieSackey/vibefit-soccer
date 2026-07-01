/**
 * Narrative Generation for VibeFit Soccer
 * 
 * Converts technical fit data into human-readable explanations.
 */

import type { RoleFitResult } from "../fitness/types";

/**
 * Generate a narrative explanation for a player's role fit
 */
export function generateRoleFitNarrative(
  playerName: string,
  roleLabel: string,
  fit: RoleFitResult
): string {
  const fitPercent = Math.round(fit.overallFit * 100);
  const positionPercent = Math.round(fit.positionFit * 100);
  
  // Opening assessment
  let narrative = `**${playerName}** as ${roleLabel}: **${fitPercent}% fit**\n\n`;
  
  // Position compatibility
  if (fit.positionFit >= 1.0) {
    narrative += `✅ Perfect positional match\n`;
  } else if (fit.positionFit >= 0.7) {
    narrative += `⚠️ Can play this position (${positionPercent}% compatibility)\n`;
  } else {
    narrative += `❌ Position mismatch (${positionPercent}% compatibility)\n`;
  }
  
  narrative += `\n**Vibe Breakdown:**\n`;
  
  // Sort by contribution (most important first)
  const sortedVibes = [...fit.vibeBreakdown].sort(
    (a, b) => b.contribution - a.contribution
  );
  
  for (const vibe of sortedVibes) {
    const playerScore = Math.round(vibe.playerScore * 100);
    const expectedScore = Math.round(vibe.expectedScore * 100);
    const importance = Math.round(vibe.importance * 100);
    
    let icon = "✅";
    let assessment = "";
    
    if (vibe.playerScore >= vibe.expectedScore * 1.2) {
      icon = "🌟";
      assessment = "Exceptional";
    } else if (vibe.playerScore >= vibe.expectedScore) {
      icon = "✅";
      assessment = "Meets expectations";
    } else if (vibe.playerScore >= vibe.expectedScore * 0.8) {
      icon = "⚠️";
      assessment = "Slightly below";
    } else {
      icon = "❌";
      assessment = "Below minimum";
    }
    
    narrative += `${icon} **${vibe.tagName}** (${importance}% importance): ${playerScore}% — ${assessment}\n`;
  }
  
  // Confidence note
  const confidencePercent = Math.round(fit.confidence * 100);
  if (fit.confidence < 0.5) {
    narrative += `\n⚠️ *Confidence: ${confidencePercent}% (limited data available)*\n`;
  }
  
  return narrative;
}

/**
 * Generate a comparison narrative for two players
 */
export function generateComparisonNarrative(
  player1Name: string,
  player2Name: string,
  roleLabel: string,
  fit1: RoleFitResult,
  fit2: RoleFitResult
): string {
  const fit1Percent = Math.round(fit1.overallFit * 100);
  const fit2Percent = Math.round(fit2.overallFit * 100);
  const difference = Math.abs(fit1Percent - fit2Percent);
  
  let narrative = `**${player1Name}** vs **${player2Name}** as ${roleLabel}\n\n`;
  
  // Overall verdict
  if (fit1.overallFit > fit2.overallFit) {
    if (difference > 10) {
      narrative += `🏆 **${player1Name}** is clearly the better fit (${fit1Percent}% vs ${fit2Percent}%)\n\n`;
    } else {
      narrative += `👍 **${player1Name}** edges it (${fit1Percent}% vs ${fit2Percent}%)\n\n`;
    }
  } else if (fit2.overallFit > fit1.overallFit) {
    if (difference > 10) {
      narrative += `🏆 **${player2Name}** is clearly the better fit (${fit2Percent}% vs ${fit1Percent}%)\n\n`;
    } else {
      narrative += `👍 **${player2Name}** edges it (${fit2Percent}% vs ${fit1Percent}%)\n\n`;
    }
  } else {
    narrative += `🤝 Very similar fit levels (both around ${fit1Percent}%)\n\n`;
  }
  
  // Key differences
  narrative += `**Key Differences:**\n`;
  
  const vibeMap1 = new Map(fit1.vibeBreakdown.map((v) => [v.tagId, v]));
  const vibeMap2 = new Map(fit2.vibeBreakdown.map((v) => [v.tagId, v]));
  
  // Find biggest vibe differences
  const differences = fit1.vibeBreakdown.map((vibe1) => {
    const vibe2 = vibeMap2.get(vibe1.tagId);
    if (!vibe2) return null;
    
    return {
      tagName: vibe1.tagName,
      player1Score: vibe1.playerScore,
      player2Score: vibe2.playerScore,
      difference: Math.abs(vibe1.playerScore - vibe2.playerScore),
    };
  }).filter((d) => d !== null && d.difference > 0.1)
    .sort((a, b) => b!.difference - a!.difference);
  
  if (differences.length === 0) {
    narrative += `Very similar vibe profiles across all attributes.\n`;
  } else {
    for (const diff of differences.slice(0, 3)) {
      if (!diff) continue;
      const p1Score = Math.round(diff.player1Score * 100);
      const p2Score = Math.round(diff.player2Score * 100);
      
      if (diff.player1Score > diff.player2Score) {
        narrative += `• **${diff.tagName}**: ${player1Name} stronger (${p1Score}% vs ${p2Score}%)\n`;
      } else {
        narrative += `• **${diff.tagName}**: ${player2Name} stronger (${p2Score}% vs ${p1Score}%)\n`;
      }
    }
  }
  
  return narrative;
}

/**
 * Generate a narrative for best players for a role
 */
export function generateBestPlayersNarrative(
  roleLabel: string,
  fits: Array<{ player: any; fit: RoleFitResult }>
): string {
  if (fits.length === 0) {
    return `No players found for ${roleLabel}.`;
  }
  
  let narrative = `**Best players for ${roleLabel}:**\n\n`;
  
  fits.slice(0, 5).forEach((item, index) => {
    const fitPercent = Math.round(item.fit.overallFit * 100);
    const rank = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"][index] || `${index + 1}.`;
    
    narrative += `${rank} **${item.player.name}** (${fitPercent}% fit)\n`;
    
    // Show top 2 strengths
    const topVibes = [...item.fit.vibeBreakdown]
      .sort((a, b) => b.playerScore - a.playerScore)
      .slice(0, 2);
    
    const strengths = topVibes
      .filter((v) => v.playerScore > 0.6)
      .map((v) => v.tagName);
    
    if (strengths.length > 0) {
      narrative += `   Strengths: ${strengths.join(", ")}\n`;
    }
    
    // Show weaknesses
    const weaknesses = item.fit.vibeBreakdown
      .filter((v) => v.playerScore < v.expectedScore * 0.8 && v.importance > 0.2)
      .map((v) => v.tagName);
    
    if (weaknesses.length > 0) {
      narrative += `   Needs work: ${weaknesses.join(", ")}\n`;
    }
    
    narrative += `\n`;
  });
  
  return narrative;
}

/**
 * Generate a tactical fit summary
 */
export function generateTacticFitNarrative(
  playerName: string,
  tacticName: string,
  tacticFit: any
): string {
  const bestRoleFit = Math.round(tacticFit.bestRole.fit * 100);
  const roleId = tacticFit.bestRole.roleId;
  
  let narrative = `**${playerName}** in **${tacticName}**\n\n`;
  
  // Best role
  narrative += `🎯 **Best Role**: ${roleId.toUpperCase()} (${bestRoleFit}% fit)\n\n`;
  
  // Style alignment
  narrative += `**Tactical Alignment:**\n`;
  const { styleAlignment } = tacticFit;
  
  const pressPercent = Math.round(styleAlignment.press * 100);
  const directPercent = Math.round(styleAlignment.directness * 100);
  const widthPercent = Math.round(styleAlignment.width * 100);
  const overallPercent = Math.round(styleAlignment.overall * 100);
  
  narrative += `• Pressing: ${getAlignmentIcon(styleAlignment.press)} ${pressPercent}%\n`;
  narrative += `• Directness: ${getAlignmentIcon(styleAlignment.directness)} ${directPercent}%\n`;
  narrative += `• Width: ${getAlignmentIcon(styleAlignment.width)} ${widthPercent}%\n`;
  narrative += `• **Overall**: ${getAlignmentIcon(styleAlignment.overall)} **${overallPercent}%**\n\n`;
  
  // Alternative roles (if any are close)
  const alternativeRoles = tacticFit.roleFits
    .filter((r: any) => r.roleId !== roleId && r.overallFit > 0.3)
    .sort((a: any, b: any) => b.overallFit - a.overallFit)
    .slice(0, 2);
  
  if (alternativeRoles.length > 0) {
    narrative += `**Could also play:**\n`;
    for (const role of alternativeRoles) {
      const fitPercent = Math.round(role.overallFit * 100);
      narrative += `• ${role.roleId.toUpperCase()}: ${fitPercent}%\n`;
    }
  }
  
  return narrative;
}

/**
 * Get alignment icon based on score
 */
function getAlignmentIcon(score: number): string {
  if (score >= 0.8) return "🌟";
  if (score >= 0.65) return "✅";
  if (score >= 0.5) return "⚖️";
  if (score >= 0.35) return "⚠️";
  return "❌";
}

/**
 * Generate a vibe profile summary
 */
export function generateVibeProfileNarrative(
  playerName: string,
  vibeProfile: any
): string {
  let narrative = `**${playerName}'s Vibe Profile**\n\n`;
  
  // Top vibes
  if (vibeProfile.topVibes && vibeProfile.topVibes.length > 0) {
    narrative += `**Top Vibes:**\n`;
    for (const vibe of vibeProfile.topVibes.slice(0, 5)) {
      const score = Math.round(vibe.score * 100);
      const confidence = Math.round(vibe.confidence * 100);
      narrative += `• **${vibe.tagName}**: ${score}% (${confidence}% confidence)\n`;
    }
    narrative += `\n`;
  }
  
  // Archetypes
  if (vibeProfile.archetypes && vibeProfile.archetypes.length > 0) {
    narrative += `**Player Archetypes:**\n`;
    for (const archetype of vibeProfile.archetypes) {
      const match = Math.round(archetype.match * 100);
      narrative += `• ${formatArchetypeId(archetype.archetypeId)}: ${match}% match\n`;
    }
  }
  
  return narrative;
}

/**
 * Format archetype ID to readable name
 */
function formatArchetypeId(id: string): string {
  return id
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

