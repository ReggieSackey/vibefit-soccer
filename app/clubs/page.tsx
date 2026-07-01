/**
 * Club Picker Page
 * 
 * Football Manager-style club selection screen.
 * Users select a league, then choose a club to manage.
 */

"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { api } from "@/convex/_generated/api";

export default function ClubsPage() {
  const router = useRouter();
  const [selectedLeague, setSelectedLeague] = useState<string | null>(null);
  
  // Get all leagues
  const leagues = useQuery(api.teams.listLeagues);
  
  // Get teams for selected league
  const teams = useQuery(
    api.teams.list,
    selectedLeague ? { league: selectedLeague } : "skip"
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-white mb-4">
            Choose Your Club
          </h1>
          <p className="text-xl text-gray-300">
            Select a club to analyze tactics and optimize your lineup
          </p>
        </div>

        {/* League Selector */}
        <div className="mb-8 flex justify-center">
          <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-white/20">
            <label className="block text-sm font-medium text-gray-300 mb-3">
              Select League
            </label>
            <select
              value={selectedLeague || ""}
              onChange={(e) => setSelectedLeague(e.target.value || null)}
              className="px-6 py-3 rounded-lg bg-white/20 text-white border border-white/30 
                       focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[300px]
                       cursor-pointer hover:bg-white/30 transition"
            >
              <option value="" className="bg-gray-800">
                -- Select a League --
              </option>
              {leagues?.map((league) => (
                <option 
                  key={league.name} 
                  value={league.name}
                  className="bg-gray-800"
                >
                  {league.name} ({league.count} teams)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Teams Grid */}
        {selectedLeague && teams && teams.length > 0 ? (
          <>
            <h2 className="text-2xl font-bold text-white mb-6 text-center">
              {selectedLeague}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {teams.map((team) => (
                <button
                  key={team._id}
                  onClick={() => router.push(`/club/${team._id}`)}
                  className="group relative bg-white/10 backdrop-blur-lg rounded-xl p-6 
                           border-2 border-white/20 hover:border-blue-400 hover:bg-white/20
                           transition-all duration-300 transform hover:scale-105
                           flex flex-col items-center justify-center gap-4"
                >
                  {/* Team Logo Placeholder */}
                  {team.logoUrl ? (
                    <img
                      src={team.logoUrl}
                      alt={team.name}
                      className="h-20 w-20 object-contain"
                    />
                  ) : (
                    <div className="h-20 w-20 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 
                                  flex items-center justify-center text-white text-2xl font-bold">
                      {team.shortName?.[0] || team.name[0]}
                    </div>
                  )}
                  
                  {/* Team Name */}
                  <div className="text-center">
                    <p className="text-white font-bold text-lg group-hover:text-blue-300 transition">
                      {team.name}
                    </p>
                    {team.managerId && (
                      <p className="text-gray-400 text-sm mt-1">
                        Manager: {team.managerId.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase())}
                      </p>
                    )}
                  </div>

                  {/* Hover Effect Overlay */}
                  <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-blue-500/0 to-purple-600/0 
                                group-hover:from-blue-500/20 group-hover:to-purple-600/20 transition-all duration-300" />
                </button>
              ))}
            </div>
          </>
        ) : selectedLeague && teams && teams.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-400 text-lg">
              No teams found in {selectedLeague}
            </p>
          </div>
        ) : !selectedLeague ? (
          <div className="text-center py-20">
            <div className="inline-block p-8 bg-white/5 rounded-xl border border-white/10">
              <p className="text-gray-400 text-lg">
                👆 Select a league to see available clubs
              </p>
            </div>
          </div>
        ) : null}

        {/* Loading State */}
        {selectedLeague && !teams && (
          <div className="text-center py-20">
            <div className="inline-block">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-white/20 border-t-white" />
              <p className="text-gray-400 mt-4">Loading teams...</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

