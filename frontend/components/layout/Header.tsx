'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Newspaper, TrendingUp, Users, Bell, BarChart3 } from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/', icon: BarChart3 },
  { name: 'Articles', href: '/articles', icon: Newspaper },
  { name: 'Trends', href: '/trends', icon: TrendingUp },
  { name: 'Entities', href: '/entities', icon: Users },
  { name: 'Alerts', href: '/alerts', icon: Bell },
];

export function Header() {
  const pathname = usePathname();

  return (
    <header className="bg-card/70 backdrop-blur-2xl border-b border-border/50 sticky top-0 z-50 shadow-2xl shadow-black/10">
      <div className="container mx-auto px-6">
        <div className="flex items-center justify-between h-20">
          <div className="flex items-center space-x-10">
            <Link href="/" className="flex items-center space-x-3 group">
              <div className="relative h-11 w-11 rounded-2xl bg-gradient-to-br from-primary via-accent to-purple-500 flex items-center justify-center shadow-xl group-hover:shadow-2xl group-hover:shadow-primary/50 smooth-transition group-hover:scale-110 group-hover:rotate-3">
                <Newspaper className="h-6 w-6 text-white" />
              </div>
              <span className="text-2xl font-display font-bold text-foreground tracking-tight group-hover:text-gradient smooth-transition">
                News Intelligence
              </span>
            </Link>

            <nav className="hidden md:flex space-x-2">
              {navigation.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;

                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`flex items-center space-x-2 px-5 py-3 rounded-xl text-sm font-bold smooth-transition ${
                      isActive
                        ? 'bg-gradient-to-r from-primary via-accent to-purple-500 text-white shadow-lg shadow-primary/40 scale-105'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 hover:scale-105'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
