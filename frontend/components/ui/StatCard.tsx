import { Card, CardContent } from './Card';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color?: string;
}

export function StatCard({ title, value, icon: Icon, trend, color = 'blue' }: StatCardProps) {
  const colorClasses = {
    blue: {
      bg: 'bg-blue-500/10',
      icon: 'text-blue-400',
      border: 'border-blue-500/20',
      glow: 'shadow-blue-500/20'
    },
    green: {
      bg: 'bg-emerald-500/10',
      icon: 'text-emerald-400',
      border: 'border-emerald-500/20',
      glow: 'shadow-emerald-500/20'
    },
    red: {
      bg: 'bg-red-500/10',
      icon: 'text-red-400',
      border: 'border-red-500/20',
      glow: 'shadow-red-500/20'
    },
    yellow: {
      bg: 'bg-amber-500/10',
      icon: 'text-amber-400',
      border: 'border-amber-500/20',
      glow: 'shadow-amber-500/20'
    },
    purple: {
      bg: 'bg-purple-500/10',
      icon: 'text-purple-400',
      border: 'border-purple-500/20',
      glow: 'shadow-purple-500/20'
    },
  };

  const currentColor = colorClasses[color as keyof typeof colorClasses];

  return (
    <Card className="relative overflow-hidden hover:-translate-y-2 smooth-transition-slow group border-2 shadow-lg card-glow-hover">
      <div className={`absolute inset-0 ${currentColor.bg} opacity-30 group-hover:opacity-50 smooth-transition`}></div>
      
      <CardContent className="relative z-10 p-7">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-3">{title}</p>
            <p className="text-5xl font-display font-bold text-foreground group-hover:scale-105 smooth-transition">{value}</p>
            {trend && (
              <p className={`text-sm mt-4 font-bold flex items-center space-x-1 ${trend.isPositive ? 'text-emerald-400' : 'text-red-400'}`}>
                <span>{trend.isPositive ? '↗' : '↘'}</span>
                <span>{trend.isPositive ? '+' : ''}{trend.value}% from yesterday</span>
              </p>
            )}
          </div>
          <div className={`p-6 rounded-2xl ${currentColor.bg} border-2 ${currentColor.border} group-hover:shadow-2xl ${currentColor.glow} smooth-transition group-hover:scale-110 group-hover:rotate-3`}>
            <Icon className={`h-9 w-9 ${currentColor.icon}`} />
          </div>
        </div>
      </CardContent>
      
      {/* Shimmer effect */}
      <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100"></div>
    </Card>
  );
}
