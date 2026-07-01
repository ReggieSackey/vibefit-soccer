interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "primary" | "success" | "warning" | "danger";
  size?: "xs" | "sm" | "md" | "lg";
}

export function Badge({ children, variant = "default", size = "md" }: BadgeProps) {
  const variants = {
    default: "bg-[#111111] text-[#b3b3b3] border border-[#00d9ff]/20",
    primary: "bg-[#0066ff]/20 text-[#00d9ff] border border-[#0066ff]/40",
    success: "bg-[#00d9ff]/20 text-[#00d9ff] border border-[#00d9ff]/40",
    warning: "bg-[#fbbf24]/20 text-[#fbbf24] border border-[#fbbf24]/40",
    danger: "bg-[#ef4444]/20 text-[#ef4444] border border-[#ef4444]/40",
  };

  const sizes = {
    xs: "text-[10px] px-1.5 py-0",
    sm: "text-xs px-2 py-0.5",
    md: "text-sm px-3 py-1",
    lg: "text-base px-4 py-1.5",
  };

  return (
    <span
      className={`inline-flex items-center rounded-sm font-semibold ${variants[variant]} ${sizes[size]}`}
    >
      {children}
    </span>
  );
}

