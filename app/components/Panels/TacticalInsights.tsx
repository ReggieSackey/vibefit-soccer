"use client";

import { BarChart3, AlertTriangle, Lightbulb, PartyPopper } from "lucide-react";
import { FitScoreBadge } from "../UI/FitScoreBadge";

interface PlayerAssignment {
  roleId: string;
  playerName: string;
  position: string;
  fitScore: number;
}

interface TacticalInsightsProps {
  assignments: PlayerAssignment[];
  totalRoles: number;
}

/**
 * Tactical Insights Panel
 * Shows analysis of the current lineup
 */
export function TacticalInsights({ assignments, totalRoles }: TacticalInsightsProps) {
  // Calculate stats
  const filledRoles = assignments.length;
  const emptyRoles = totalRoles - filledRoles;
  const averageFit = assignments.length > 0
    ? assignments.reduce((sum, a) => sum + a.fitScore, 0) / assignments.length
    : 0;
  
  // Count fit levels
  const excellent = assignments.filter(a => a.fitScore >= 0.8).length;
  const good = assignments.filter(a => a.fitScore >= 0.6 && a.fitScore < 0.8).length;
  const average = assignments.filter(a => a.fitScore >= 0.4 && a.fitScore < 0.6).length;
  const poor = assignments.filter(a => a.fitScore < 0.4).length;
  
  // Get best and worst fits
  const bestFit = assignments.length > 0 
    ? assignments.reduce((best, curr) => curr.fitScore > best.fitScore ? curr : best)
    : null;
  const worstFit = assignments.length > 0
    ? assignments.reduce((worst, curr) => curr.fitScore < worst.fitScore ? curr : worst)
    : null;
  
  // Lineup completion percentage
  const completionPercent = (filledRoles / totalRoles) * 100;
  
  return (
    <div className="bg-gray-900 rounded-lg p-4 space-y-4">
      <h3 className="text-md font-bold text-white flex items-center gap-2">
        <BarChart3 size={18} />
        <span>Lineup Analysis</span>
      </h3>
      
      {/* Completion Status */}
      <div>
        <div className="flex justify-between text-sm mb-2">
          <span className="text-gray-300">Lineup Completion</span>
          <span className="text-white font-semibold">
            {filledRoles}/{totalRoles} ({completionPercent.toFixed(0)}%)
          </span>
        </div>
        <div className="w-full bg-gray-700 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all ${
              completionPercent === 100
                ? "bg-green-500"
                : completionPercent >= 80
                ? "bg-blue-500"
                : "bg-yellow-500"
            }`}
            style={{ width: `${completionPercent}%` }}
          />
        </div>
        {emptyRoles > 0 && (
          <p className="text-xs text-gray-400 mt-1">
            {emptyRoles} {emptyRoles === 1 ? "position" : "positions"} remaining
          </p>
        )}
      </div>
      
      {/* Average Fit Score */}
      {assignments.length > 0 && (
        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-gray-300">Average Fit</span>
            <FitScoreBadge score={averageFit} size="sm" />
          </div>
          
          {/* Fit Distribution */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex justify-between bg-gray-800 p-2 rounded">
              <span className="text-green-300">Excellent:</span>
              <span className="text-white font-semibold">{excellent}</span>
            </div>
            <div className="flex justify-between bg-gray-800 p-2 rounded">
              <span className="text-blue-300">Good:</span>
              <span className="text-white font-semibold">{good}</span>
            </div>
            <div className="flex justify-between bg-gray-800 p-2 rounded">
              <span className="text-yellow-300">Average:</span>
              <span className="text-white font-semibold">{average}</span>
            </div>
            <div className="flex justify-between bg-gray-800 p-2 rounded">
              <span className="text-red-300">Poor:</span>
              <span className="text-white font-semibold">{poor}</span>
            </div>
          </div>
        </div>
      )}
      
      {/* Best/Worst Fits */}
      {bestFit && worstFit && assignments.length > 2 && (
        <div className="space-y-2">
          <div className="bg-green-900/30 border border-green-700 rounded p-2">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-xs text-green-300">Best Fit</p>
                <p className="text-sm text-white font-semibold">{bestFit.playerName}</p>
                <p className="text-xs text-gray-400">{bestFit.roleId.toUpperCase()}</p>
              </div>
              <FitScoreBadge score={bestFit.fitScore} size="sm" />
            </div>
          </div>
          
          {worstFit.fitScore < 0.6 && (
            <div className="bg-yellow-900/30 border border-yellow-700 rounded p-2">
              <div className="flex justify-between items-center">
                <div>
                  <div className="flex items-center gap-1 text-xs text-yellow-300">
                    <AlertTriangle size={12} />
                    <span>Needs Improvement</span>
                  </div>
                  <p className="text-sm text-white font-semibold">{worstFit.playerName}</p>
                  <p className="text-xs text-gray-400">{worstFit.roleId.toUpperCase()}</p>
                </div>
                <FitScoreBadge score={worstFit.fitScore} size="sm" />
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* Empty state */}
      {assignments.length === 0 && (
        <div className="text-center py-6">
          <p className="text-gray-400 text-sm">
            Start dragging players onto the pitch to see tactical insights.
          </p>
        </div>
      )}
      
      {/* Recommendations */}
      {assignments.length > 0 && poor > 0 && (
        <div className="bg-red-900/20 border border-red-700/50 rounded p-3">
          <div className="flex items-center gap-1 text-xs text-red-300 font-semibold mb-1">
            <Lightbulb size={12} />
            <span>Recommendation</span>
          </div>
          <p className="text-xs text-gray-300">
            Consider replacing {poor} {poor === 1 ? "player" : "players"} with low fit scores to improve overall tactical alignment.
          </p>
        </div>
      )}
      
      {completionPercent === 100 && averageFit >= 0.7 && (
        <div className="bg-green-900/20 border border-green-700/50 rounded p-3">
          <div className="flex items-center gap-1 text-xs text-green-300 font-semibold mb-1">
            <PartyPopper size={12} />
            <span>Excellent Lineup!</span>
          </div>
          <p className="text-xs text-gray-300">
            Your lineup has strong tactical alignment. Consider saving this formation.
          </p>
        </div>
      )}
    </div>
  );
}

