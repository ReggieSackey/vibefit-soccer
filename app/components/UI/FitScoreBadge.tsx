import { Star, CheckCircle2, Scale, AlertTriangle, XCircle } from "lucide-react";

interface FitScoreBadgeProps {
  score: number; // 0-1
  size?: "xs" | "sm" | "md" | "lg";
  showPercentage?: boolean;
}

export function FitScoreBadge({ score, size = "md", showPercentage = true }: FitScoreBadgeProps) {
  const percentage = Math.round(score * 100);
  
  // Color based on fit score - high contrast for visibility
  const getColor = (score: number) => {
    if (score >= 0.8) return "bg-[#00d9ff]/40 text-white border border-[#00d9ff]";
    if (score >= 0.65) return "bg-[#0066ff]/40 text-white border border-[#0066ff]";
    if (score >= 0.5) return "bg-[#7c3aed]/40 text-white border border-[#a78bfa]";
    if (score >= 0.35) return "bg-[#fbbf24]/50 text-black border border-[#fbbf24]";
    return "bg-[#ef4444]/50 text-white border border-[#ef4444]";
  };

  const getIcon = (score: number) => {
    const iconSize = size === "xs" ? 10 : size === "sm" ? 12 : size === "md" ? 14 : 16;
    if (score >= 0.8) return <Star size={iconSize} className="fill-current" />;
    if (score >= 0.65) return <CheckCircle2 size={iconSize} />;
    if (score >= 0.5) return <Scale size={iconSize} />;
    if (score >= 0.35) return <AlertTriangle size={iconSize} />;
    return <XCircle size={iconSize} />;
  };

  const sizes = {
    xs: "text-[10px] px-1.5 py-0",
    sm: "text-xs px-2 py-0.5",
    md: "text-sm px-3 py-1.5",
    lg: "text-base px-4 py-2",
  };
  
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${getColor(score)} ${sizes[size]} rounded-sm font-bold`}
      style={{
        fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        textShadow: '0 1px 2px rgba(0, 0, 0, 0.8)',
      }}
    >
      {getIcon(score)}
      {showPercentage && <span className="font-bold">{percentage}%</span>}
    </span>
  );
}

