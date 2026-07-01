interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "success" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  children: React.ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  children,
  className = "",
  ...props
}: ButtonProps) {
  const variants = {
    primary: "bg-[#0066ff] hover:bg-[#0052cc] text-white border border-[#00d9ff]/30 glow-cyan-hover",
    secondary: "bg-[#111111] hover:bg-[#1a1a1a] text-white border border-[#00d9ff]/20 hover:border-[#00d9ff]/40",
    success: "bg-[#00d9ff]/20 hover:bg-[#00d9ff]/30 text-[#00d9ff] border border-[#00d9ff]/40",
    danger: "bg-[#ef4444]/20 hover:bg-[#ef4444]/30 text-[#ef4444] border border-[#ef4444]/40",
    ghost: "bg-transparent hover:bg-[#111111] text-[#b3b3b3] border border-transparent hover:border-[#00d9ff]/20",
  };

  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2 text-base",
    lg: "px-6 py-3 text-lg",
  };

  return (
    <button
      className={`
        ${variants[variant]}
        ${sizes[size]}
        rounded-sm font-semibold
        transition-all duration-200
        disabled:opacity-50 disabled:cursor-not-allowed
        focus:outline-none focus:ring-1 focus:ring-[#00d9ff] focus:ring-offset-1 focus:ring-offset-[#0a0a0a]
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}

