import { cn } from '@/lib/utils';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'success' | 'danger' | 'warning';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variants = {
    default: 'bg-muted text-muted-foreground hover:bg-muted/80 border border-border',
    secondary: 'bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20',
    success: 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20',
    danger: 'bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20',
    warning: 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/20',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-all duration-200',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
