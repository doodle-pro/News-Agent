'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Alert } from '@/types';
import { formatDate, getSeverityColor } from '@/lib/utils';
import { 
  AlertTriangle, 
  CheckCircle, 
  TrendingUp, 
  TrendingDown,
  Bell, 
  Filter,
  Check,
  X,
  Zap,
  ExternalLink,
  Sparkles
} from 'lucide-react';
import { useState, useMemo } from 'react';
import Link from 'next/link';

export default function AlertsPage() {
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState<'all' | 'breaking_news' | 'sentiment_shift'>('all');
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');
  const [showReadAlerts, setShowReadAlerts] = useState(true);

  const { data: alerts, isLoading } = useQuery<Alert[]>({
    queryKey: ['alerts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('alerts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return data || [];
    },
  });

  const markAsReadMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const { error } = await supabase.rpc('mark_alert_as_read', {
        alert_id: alertId,
      });

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const unreadIds = unreadAlerts.map(a => a.id);
      await Promise.all(
        unreadIds.map(id => 
          supabase.rpc('mark_alert_as_read', { alert_id: id })
        )
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  // Filter alerts
  const filteredAlerts = useMemo(() => {
    let filtered = alerts || [];

    // Filter by type
    if (filterType !== 'all') {
      filtered = filtered.filter(a => a.alert_type === filterType);
    }

    // Filter by severity
    if (filterSeverity !== 'all') {
      filtered = filtered.filter(a => a.severity === filterSeverity);
    }

    // Filter by read status
    if (!showReadAlerts) {
      filtered = filtered.filter(a => !a.is_read);
    }

    return filtered;
  }, [alerts, filterType, filterSeverity, showReadAlerts]);

  const unreadAlerts = alerts?.filter(a => !a.is_read) || [];
  const readAlerts = alerts?.filter(a => a.is_read) || [];

  // Categorize by severity
  const criticalAlerts = filteredAlerts.filter(a => a.severity === 'critical');
  const breakingNewsAlerts = filteredAlerts.filter(a => a.alert_type === 'breaking_news');
  const sentimentShiftAlerts = filteredAlerts.filter(a => a.alert_type === 'sentiment_shift');

  const getAlertIcon = (type: string) => {
    switch (type) {
      case 'breaking_news':
        return <Bell className="h-5 w-5" />;
      case 'sentiment_shift':
        return <TrendingUp className="h-5 w-5" />;
      default:
        return <AlertTriangle className="h-5 w-5" />;
    }
  };

  const renderAlert = (alert: Alert) => {
    const metadata = alert.metadata as any;
    const avgSentiment = metadata?.avg_sentiment || metadata?.recent_sentiment || 0;
    const direction = metadata?.direction;
    const shift = metadata?.shift;

    // Interpret the alert
    let interpretation = '';
    let sentimentBadge = null;

    if (alert.alert_type === 'breaking_news') {
      const sourceCount = metadata?.source_count || 0;
      const articleCount = metadata?.article_count || 0;
      
      // Use actionable insight if available
      if (metadata?.actionable_insight) {
        interpretation = metadata.actionable_insight;
      } else {
        interpretation = `${sourceCount} sources reporting across ${articleCount} articles. `;

        if (avgSentiment > 0.3) {
          interpretation += 'Positive coverage tone suggests favorable developments.';
          sentimentBadge = { label: 'Positive Coverage', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' };
        } else if (avgSentiment < -0.3) {
          interpretation += 'Negative coverage indicates concerns or adverse developments.';
          sentimentBadge = { label: 'Negative Coverage', color: 'bg-red-500/10 text-red-400 border-red-500/30' };
        } else {
          interpretation += 'Neutral coverage, reporting factual developments.';
          sentimentBadge = { label: 'Neutral Coverage', color: 'bg-muted text-muted-foreground border-border' };
        }
      }
    } else if (alert.alert_type === 'sentiment_shift') {
      // Use actionable insight if available
      if (metadata?.actionable_insight) {
        interpretation = metadata.actionable_insight;
      } else {
        const recentSentiment = metadata?.recent_sentiment || 0;
        const baselineSentiment = metadata?.baseline_sentiment || 0;
        interpretation = `Sentiment shifted from ${baselineSentiment.toFixed(2)} to ${recentSentiment.toFixed(2)}.`;
      }

      if (direction === 'positive') {
        sentimentBadge = { label: '↑ Improving', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' };
      } else {
        sentimentBadge = { label: '↓ Declining', color: 'bg-red-500/10 text-red-400 border-red-500/30' };
      }
    }

    return (
      <div
        key={alert.id}
        className={`group relative overflow-hidden rounded-2xl transition-all smooth-transition border-2 ${
          alert.severity === 'critical'
            ? 'border-red-500/50 bg-red-500/5 hover:border-red-500 hover:shadow-xl hover:shadow-red-500/20'
            : alert.severity === 'high'
            ? 'border-orange-500/50 bg-orange-500/5 hover:border-orange-500 hover:shadow-xl hover:shadow-orange-500/20'
            : alert.severity === 'medium'
            ? 'border-amber-500/50 bg-amber-500/5 hover:border-amber-500 hover:shadow-xl hover:shadow-amber-500/20'
            : 'border-blue-500/50 bg-blue-500/5 hover:border-blue-500 hover:shadow-xl hover:shadow-blue-500/20'
        } ${alert.is_read ? 'opacity-70' : ''} hover:-translate-y-1`}
      >
        {/* Shimmer effect on hover */}
        <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100"></div>

        {/* Severity Bar */}
        <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${
          alert.severity === 'critical' ? 'bg-gradient-to-b from-red-500 to-red-600' :
          alert.severity === 'high' ? 'bg-gradient-to-b from-orange-500 to-orange-600' :
          alert.severity === 'medium' ? 'bg-gradient-to-b from-amber-500 to-amber-600' :
          'bg-gradient-to-b from-blue-500 to-blue-600'
        }`}></div>

        <div className="relative z-10 p-6 space-y-4">
          <div className="flex items-start space-x-4">
            {/* Icon */}
            <div className={`p-3 rounded-xl shadow-lg flex-shrink-0 ${
              alert.severity === 'critical' ? 'bg-gradient-to-br from-red-500 to-red-600' :
              alert.severity === 'high' ? 'bg-gradient-to-br from-orange-500 to-orange-600' :
              alert.severity === 'medium' ? 'bg-gradient-to-br from-amber-500 to-amber-600' :
              'bg-gradient-to-br from-blue-500 to-blue-600'
            }`}>
              <div className="text-white">
                {getAlertIcon(alert.alert_type)}
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <h3 className="font-bold text-foreground text-lg">{alert.title}</h3>
                    <Badge variant={alert.severity === 'critical' ? 'danger' : alert.severity === 'high' ? 'warning' : 'default'}>
                      {alert.severity}
                    </Badge>
                    <Badge variant="secondary" className="font-semibold">
                      {alert.alert_type === 'breaking_news' ? '📰 Breaking News' : '📊 Sentiment Shift'}
                    </Badge>
                    {!alert.is_read && (
                      <Badge className="bg-primary/10 text-primary border-primary/30 animate-pulse">
                        <Sparkles className="h-3 w-3 mr-1" />
                        New
                      </Badge>
                    )}
                    {sentimentBadge && (
                      <span className={`text-xs px-2 py-1 rounded-full border ${sentimentBadge.color} font-semibold`}>
                        {sentimentBadge.label}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground leading-relaxed">{alert.description}</p>
                </div>
              </div>

              {/* Interpretation */}
              {interpretation && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-3">
                  <p className="text-xs font-bold text-primary mb-1">💡 WHY THIS MATTERS:</p>
                  <p className="text-sm text-foreground leading-relaxed">{interpretation}</p>
                </div>
              )}

              {/* Reasons */}
              {metadata?.reasons && metadata.reasons.length > 0 && (
                <div className={`border rounded-xl p-3 ${
                  alert.severity === 'critical' ? 'bg-red-500/5 border-red-500/20' :
                  alert.severity === 'high' ? 'bg-orange-500/5 border-orange-500/20' :
                  'bg-amber-500/5 border-amber-500/20'
                }`}>
                  <p className="text-xs font-bold text-foreground mb-2 flex items-center">
                    <Zap className="h-3 w-3 mr-1" />
                    WHY THIS IS HAPPENING:
                  </p>
                  <ul className="space-y-1">
                    {metadata.reasons.map((reason: string, idx: number) => (
                      <li key={idx} className="text-xs text-foreground leading-relaxed flex items-start">
                        <span className="mr-2">•</span>
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Themes */}
              {metadata?.themes && metadata.themes.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-foreground mb-2">Related Topics:</p>
                  <div className="flex flex-wrap gap-2">
                    {metadata.themes.map((theme: string, idx: number) => (
                      <span key={idx} className="text-xs px-2 py-1 bg-purple-500/10 text-purple-400 rounded-full border border-purple-500/30 font-semibold">
                        {theme}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Articles */}
              {metadata?.top_articles && metadata.top_articles.length > 0 && (
                <div className="bg-muted/30 border border-border rounded-xl p-3">
                  <p className="text-xs font-bold text-foreground mb-2 flex items-center">
                    <Bell className="h-3 w-3 mr-1" />
                    KEY ARTICLES:
                  </p>
                  <div className="space-y-2">
                    {metadata.top_articles.map((article: any, idx: number) => (
                      <a
                        key={idx}
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block hover:bg-card p-2 rounded-lg transition-colors group/article"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1">
                            <p className="text-xs font-semibold text-foreground group-hover/article:text-primary leading-tight flex items-center">
                              <ExternalLink className="h-3 w-3 mr-1" />
                              {article.title}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {article.source}
                            </p>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded whitespace-nowrap font-bold ${
                            article.sentiment === 'positive' ? 'bg-emerald-500/10 text-emerald-400' :
                            article.sentiment === 'negative' ? 'bg-red-500/10 text-red-400' :
                            'bg-muted text-muted-foreground'
                          }`}>
                            {article.sentiment_score > 0 ? '+' : ''}{article.sentiment_score.toFixed(2)}
                          </span>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommendation */}
              {metadata?.recommendation && (
                <div className={`border-l-4 rounded-r-xl p-3 ${
                  direction === 'positive'
                    ? 'bg-emerald-500/5 border-emerald-500'
                    : 'bg-red-500/5 border-red-500'
                }`}>
                  <p className="text-xs font-bold text-foreground mb-1">🎯 RECOMMENDED ACTION:</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{metadata.recommendation}</p>
                </div>
              )}

              {/* Metadata Tags */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
                <div className="flex flex-wrap gap-2 text-xs">
                  {alert.alert_type === 'breaking_news' && metadata && (
                    <>
                      <span className="bg-card px-3 py-1.5 rounded-full border border-border font-semibold text-foreground">
                        📰 {metadata.article_count}
                      </span>
                      <span className="bg-card px-3 py-1.5 rounded-full border border-border font-semibold text-foreground">
                        📡 {metadata.source_count}
                      </span>
                      <span className={`px-3 py-1.5 rounded-full border font-semibold ${
                        avgSentiment > 0.3 ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                        avgSentiment < -0.3 ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                        'bg-muted text-muted-foreground border-border'
                      }`}>
                        {avgSentiment > 0 ? '+' : ''}{avgSentiment.toFixed(2)}
                      </span>
                    </>
                  )}
                  {alert.alert_type === 'sentiment_shift' && metadata && (
                    <>
                      <span className="bg-purple-500/10 text-purple-400 px-3 py-1.5 rounded-full border border-purple-500/30 font-semibold">
                        {((shift || 0) * 100).toFixed(0)}%
                      </span>
                      <span className="bg-primary/10 text-primary px-3 py-1.5 rounded-full border border-primary/30 font-semibold">
                        {(metadata.baseline_sentiment || 0).toFixed(2)} → {(metadata.recent_sentiment || 0).toFixed(2)}
                      </span>
                    </>
                  )}
                  <span className="text-muted-foreground font-medium">{formatDate(alert.created_at)}</span>
                </div>
                
                {!alert.is_read && (
                  <button
                    onClick={() => markAsReadMutation.mutate(alert.id)}
                    className="px-4 py-1.5 bg-primary text-white rounded-lg hover:bg-accent transition-colors text-xs font-bold flex items-center space-x-1 shadow-md"
                    disabled={markAsReadMutation.isPending}
                  >
                    <Check className="h-3 w-3" />
                    <span>Mark Read</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="relative overflow-hidden rounded-3xl">
        <div className="absolute inset-0 bg-gradient-to-br from-orange-500 via-red-500 to-pink-600 opacity-90"></div>
        <div className="absolute inset-0 bg-gradient-radial"></div>
        
        <div className="relative z-10 px-8 py-12 md:px-12 md:py-16">
          <div className="max-w-4xl">
            <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 mb-4 animate-fade-in">
              <div className="h-2 w-2 rounded-full bg-amber-300 animate-pulse"></div>
              <span className="text-sm font-semibold text-white">Real-time Monitoring</span>
            </div>
            
            <h1 className="text-4xl md:text-6xl font-display font-bold text-white mb-4 tracking-tight leading-tight animate-slide-up">
              Alert Center
            </h1>
            
            <p className="text-lg text-orange-100 font-medium max-w-2xl leading-relaxed animate-fade-in">
              Stay informed about breaking news and significant sentiment shifts across global coverage
            </p>
          </div>
        </div>
        
        <div className="absolute top-10 right-10 w-72 h-72 bg-amber-500/30 rounded-full blur-3xl animate-pulse-slow"></div>
        <div className="absolute bottom-10 right-40 w-96 h-96 bg-red-500/20 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '1s' }}></div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 animate-fade-in">
        <Card className="border border-primary/20 shadow-glow hover:shadow-xl transition-all hover:-translate-y-1">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide">Total</p>
                <p className="text-3xl font-display font-bold text-foreground mt-1">{alerts?.length || 0}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg">
                <AlertTriangle className="h-6 w-6 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-orange-500/30 shadow-glow-accent hover:shadow-xl transition-all hover:-translate-y-1 bg-orange-500/5">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide">Unread</p>
                <p className="text-3xl font-display font-bold text-orange-600 mt-1">{unreadAlerts.length}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center shadow-lg shadow-orange-500/50 animate-pulse">
                <Bell className="h-6 w-6 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-emerald-500/30 shadow-glow-accent hover:shadow-xl transition-all hover:-translate-y-1">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide">Read</p>
                <p className="text-3xl font-display font-bold text-emerald-600 mt-1">{readAlerts.length}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center shadow-lg shadow-emerald-500/50">
                <CheckCircle className="h-6 w-6 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-red-500/30 shadow-glow-accent hover:shadow-xl transition-all hover:-translate-y-1">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide">Critical</p>
                <p className="text-3xl font-display font-bold text-red-600 mt-1">{criticalAlerts.length}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow-lg shadow-red-500/50">
                <Zap className="h-6 w-6 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-blue-500/30 shadow-glow-accent hover:shadow-xl transition-all hover:-translate-y-1">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide">Breaking</p>
                <p className="text-3xl font-display font-bold text-blue-600 mt-1">{breakingNewsAlerts.length}</p>
              </div>
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-500/50">
                <Bell className="h-6 w-6 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Actions */}
      <Card className="border border-purple-500/30 shadow-glow animate-fade-in">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center space-x-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-bold text-foreground">Filters:</span>
              </div>
              
              {/* Type Filter */}
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="px-4 py-2 rounded-lg border-2 border-border bg-card text-foreground font-semibold text-sm hover:border-primary transition-colors cursor-pointer"
              >
                <option value="all">All Types</option>
                <option value="breaking_news">📰 Breaking News</option>
                <option value="sentiment_shift">📊 Sentiment Shifts</option>
              </select>

              {/* Severity Filter */}
              <select
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value as any)}
                className="px-4 py-2 rounded-lg border-2 border-border bg-card text-foreground font-semibold text-sm hover:border-primary transition-colors cursor-pointer"
              >
                <option value="all">All Severities</option>
                <option value="critical">🔴 Critical</option>
                <option value="high">🟠 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🔵 Low</option>
              </select>

              {/* Show/Hide Read */}
              <button
                onClick={() => setShowReadAlerts(!showReadAlerts)}
                className={`px-4 py-2 rounded-lg border-2 font-bold text-sm transition-all ${
                  showReadAlerts
                    ? 'bg-primary text-white border-primary shadow-lg'
                    : 'bg-card text-muted-foreground border-border hover:border-primary'
                }`}
              >
                {showReadAlerts ? 'Showing Read' : 'Hiding Read'}
              </button>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              {unreadAlerts.length > 0 && (
                <button
                  onClick={() => markAllAsReadMutation.mutate()}
                  disabled={markAllAsReadMutation.isPending}
                  className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-green-500 text-white rounded-xl font-bold text-sm hover:shadow-xl hover:shadow-emerald-500/30 transition-all flex items-center space-x-2 disabled:opacity-50"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>Mark All Read</span>
                </button>
              )}
              <Badge className="bg-muted text-foreground border-border text-sm px-4 py-2">
                {filteredAlerts.length} alerts
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Alerts List */}
      {isLoading ? (
        <div className="text-center py-20">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4 animate-pulse">
            <Bell className="h-8 w-8 text-primary" />
          </div>
          <p className="text-muted-foreground text-lg font-medium">Loading alerts...</p>
        </div>
      ) : filteredAlerts.length > 0 ? (
        <div className="space-y-4 animate-slide-up">
          {filteredAlerts.map(renderAlert)}
        </div>
      ) : (
        <Card className="border-2 border-dashed border-border">
          <CardContent className="p-16">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-muted mb-6">
                <Bell className="h-10 w-10 text-muted-foreground" />
              </div>
              <h3 className="text-2xl font-bold text-foreground mb-2">No alerts to show</h3>
              <p className="text-muted-foreground text-lg mb-6">
                {filterType !== 'all' || filterSeverity !== 'all' 
                  ? 'Try adjusting your filters to see more alerts'
                  : 'New alerts will appear here when breaking news or sentiment shifts are detected'
                }
              </p>
              {(filterType !== 'all' || filterSeverity !== 'all') && (
                <button
                  onClick={() => {
                    setFilterType('all');
                    setFilterSeverity('all');
                  }}
                  className="px-6 py-3 bg-primary text-white rounded-xl font-bold hover:bg-accent transition-colors shadow-lg"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
