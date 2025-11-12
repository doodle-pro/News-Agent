'use client';

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Trend, ArticleWithAnalysis } from '@/types';
import { TrendingUp, TrendingDown, Minus, Zap, ArrowUpRight, ArrowDownRight, Activity, ChevronRight, X } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Area, AreaChart, Legend } from 'recharts';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import { formatDate } from '@/lib/utils';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
const SENTIMENT_COLORS = ['#10b981', '#9ca3af', '#ef4444'];

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// Trend momentum calculation
const calculateMomentum = (trend: Trend, historicalData: Trend[] = []) => {
  const velocity = trend.article_count / Math.max(1, getHoursSinceFirstSeen(trend));
  const acceleration = historicalData.length > 1 
    ? trend.article_count - (historicalData[historicalData.length - 2]?.article_count || 0)
    : 0;
  
  return {
    velocity: velocity.toFixed(2),
    acceleration,
    status: acceleration > 0 ? 'accelerating' : acceleration < 0 ? 'decelerating' : 'steady'
  };
};

// Calculate hours since first seen
const getHoursSinceFirstSeen = (trend: Trend) => {
  const firstSeen = new Date(trend.first_seen);
  const now = new Date();
  return Math.max(1, Math.floor((now.getTime() - firstSeen.getTime()) / (1000 * 60 * 60)));
};

// Simple trend prediction (linear extrapolation)
const predictTrend = (trend: Trend, hoursAhead: number = 24) => {
  const currentVelocity = trend.article_count / Math.max(1, getHoursSinceFirstSeen(trend));
  const predictedCount = Math.round(trend.article_count + (currentVelocity * hoursAhead));
  const confidence = Math.min(95, Math.max(30, 70 - (hoursAhead / 24) * 20)); // Confidence decreases over time
  
  return {
    predictedCount,
    confidence,
    prediction: predictedCount > trend.article_count * 1.5 ? 'surge' : 
                predictedCount < trend.article_count * 0.5 ? 'decline' : 'stable'
  };
};

export default function TrendsPage() {
  const [selectedTrend, setSelectedTrend] = useState<Trend | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'all' | 'emerging' | 'declining'>('all');

  // Fetch today's trends
  const { data: trends, isLoading } = useQuery<Trend[]>({
    queryKey: ['trends'],
    queryFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      const { data, error } = await supabase
        .from('trends')
        .select('*')
        .eq('date', today)
        .order('trending_score', { ascending: false })
        .limit(20);

      if (error) throw error;
      return (data || []).map((trend: Trend | (Trend & Record<string, unknown>)) => ({
        ...trend,
        trending_score: toNumber((trend as any).trending_score),
        sentiment_avg: toNumber((trend as any).sentiment_avg)
      }));
    },
  });

  // Fetch historical data for trend prediction
  const { data: historicalTrends } = useQuery<Trend[]>({
    queryKey: ['historical-trends'],
    queryFn: async () => {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const { data, error } = await supabase
        .from('trends')
        .select('*')
        .gte('date', sevenDaysAgo.toISOString().split('T')[0])
        .order('date', { ascending: true });

      if (error) throw error;
      return (data || []).map((trend: Trend | (Trend & Record<string, unknown>)) => ({
        ...trend,
        trending_score: toNumber((trend as any).trending_score),
        sentiment_avg: toNumber((trend as any).sentiment_avg)
      }));
    },
  });

  // Fetch articles for selected trend
  const { data: selectedTrendArticles, isLoading: articlesLoading } = useQuery<ArticleWithAnalysis[]>({
    queryKey: ['trend-articles', selectedTrend?.topic],
    queryFn: async () => {
      if (!selectedTrend) return [];
      
      // First, get article IDs that have this theme
      const { data: analyses, error: analysisError } = await supabase
        .from('article_analysis')
        .select('article_id, themes');
      
      if (analysisError) throw analysisError;
      
      // Filter for articles that contain the trend topic in their themes
      const matchingArticleIds = (analyses || [])
        .filter(a => a.themes && Array.isArray(a.themes) && a.themes.includes(selectedTrend.topic))
        .map(a => a.article_id);
      
      if (matchingArticleIds.length === 0) return [];
      
      // Now get the full articles
      const { data, error } = await supabase
        .from('articles')
        .select(`
          *,
          article_analysis (
            sentiment,
            sentiment_score,
            summary,
            themes
          )
        `)
        .in('id', matchingArticleIds)
        .order('published_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedTrend,
  });

  // Calculate momentum for trends
  const trendsWithMomentum = useMemo(() => {
    if (!trends) return [];
    return trends.map(trend => {
      const trendHistory = historicalTrends?.filter(h => h.topic === trend.topic) || [];
      const momentum = calculateMomentum(trend, trendHistory);
      const prediction = predictTrend(trend);
      
      return {
        ...trend,
        momentum,
        prediction,
        isEmerging: momentum.status === 'accelerating' && getHoursSinceFirstSeen(trend) < 24,
        isDeclining: momentum.status === 'decelerating' || prediction.prediction === 'decline'
      };
    });
  }, [trends, historicalTrends]);

  // Filter trends based on view mode
  const filteredTrends = useMemo(() => {
    if (viewMode === 'emerging') {
      return trendsWithMomentum.filter(t => t.isEmerging);
    } else if (viewMode === 'declining') {
      return trendsWithMomentum.filter(t => t.isDeclining);
    }
    return trendsWithMomentum;
  }, [trendsWithMomentum, viewMode]);

  const topTrends = filteredTrends.slice(0, 10);
  
  // Chart data with click handlers
  const chartData = topTrends.map((trend) => ({
    name: trend.topic.length > 20 ? trend.topic.substring(0, 20) + '...' : trend.topic,
    fullName: trend.topic,
    score: Number(trend.trending_score.toFixed(1)),
    articles: trend.article_count,
    sentiment: trend.sentiment_avg,
    trendId: trend.id,
  }));

  // Comparison data
  const comparisonData = useMemo(() => {
    if (selectedForCompare.length === 0) return [];
    
    const selectedTrends = trendsWithMomentum.filter(t => selectedForCompare.includes(t.id));
    const dates = [...new Set(historicalTrends?.map(h => h.date) || [])].sort();
    
    return dates.map(date => {
      const dataPoint: any = { date };
      selectedTrends.forEach(trend => {
        const historical = historicalTrends?.find(h => h.date === date && h.topic === trend.topic);
        dataPoint[trend.topic] = historical?.trending_score || 0;
      });
      return dataPoint;
    });
  }, [selectedForCompare, trendsWithMomentum, historicalTrends]);

  const sentimentData = topTrends.reduce(
    (acc: Array<{ name: string; value: number }>, trend) => {
      if (trend.sentiment_avg > 0.2) {
        acc[0].value += 1;
      } else if (trend.sentiment_avg < -0.2) {
        acc[2].value += 1;
      } else {
        acc[1].value += 1;
      }
      return acc;
    },
    [
      { name: 'Positive', value: 0 },
      { name: 'Neutral', value: 0 },
      { name: 'Negative', value: 0 },
    ]
  );

  // Handle chart click
  const handleChartClick = (data: any) => {
    if (data && data.trendId) {
      const trend = trendsWithMomentum.find(t => t.id === data.trendId);
      if (trend) setSelectedTrend(trend);
    }
  };

  // Toggle trend selection for comparison
  const toggleCompareSelection = (trendId: string) => {
    setSelectedForCompare(prev => {
      if (prev.includes(trendId)) {
        return prev.filter(id => id !== trendId);
      } else if (prev.length < 4) {
        return [...prev, trendId];
      }
      return prev;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header with View Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Trending Topics</h1>
          <p className="text-muted-foreground mt-1">Discover what&rsquo;s making headlines today</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* View Mode Switcher */}
          <div className="flex items-center space-x-1 bg-card border-2 border-border rounded-xl p-1 shadow-sm">
            <button
              onClick={() => setViewMode('all')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all smooth-transition ${
                viewMode === 'all' 
                  ? 'bg-gradient-to-r from-primary to-accent text-white shadow-lg shadow-primary/30' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              All Trends
            </button>
            <button
              onClick={() => setViewMode('emerging')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all smooth-transition flex items-center space-x-1 ${
                viewMode === 'emerging' 
                  ? 'bg-gradient-to-r from-emerald-500 to-green-500 text-white shadow-lg shadow-emerald-500/30' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>Emerging</span>
            </button>
            <button
              onClick={() => setViewMode('declining')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all smooth-transition flex items-center space-x-1 ${
                viewMode === 'declining' 
                  ? 'bg-gradient-to-r from-red-500 to-orange-500 text-white shadow-lg shadow-red-500/30' 
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              }`}
            >
              <ArrowDownRight className="h-4 w-4" />
              <span>Declining</span>
            </button>
          </div>

          {/* Compare Mode Toggle */}
          <button
            onClick={() => {
              setCompareMode(!compareMode);
              if (!compareMode) setSelectedForCompare([]);
            }}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all smooth-transition border-2 shadow-sm ${
              compareMode
                ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white border-purple-500 shadow-lg shadow-purple-500/30'
                : 'bg-card text-foreground border-border hover:border-purple-500 hover:shadow-md'
            }`}
          >
            {compareMode ? 'Exit Compare' : 'Compare Trends'}
          </button>
        </div>
      </div>

      {/* Comparison Mode Banner */}
      {compareMode && (
        <Card className="border-2 border-purple-500/30 bg-gradient-to-r from-purple-500/5 to-pink-500/5 shadow-lg animate-fade-in">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg animate-float">
                  <Activity className="h-6 w-6 text-white" />
                </div>
                <div>
                  <p className="font-bold text-foreground text-lg">
                    Comparison Mode Active
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Select up to 4 trends to compare their trajectories
                    {selectedForCompare.length > 0 && ` • ${selectedForCompare.length} selected`}
                  </p>
                </div>
              </div>
              {selectedForCompare.length > 0 && (
                <button
                  onClick={() => setSelectedForCompare([])}
                  className="px-4 py-2 rounded-lg text-sm text-purple-600 hover:text-white hover:bg-purple-500 font-bold border-2 border-purple-500 transition-all smooth-transition"
                >
                  Clear Selection
                </button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Trend Comparison Chart */}
      {compareMode && selectedForCompare.length >= 2 && (
        <Card className="border-2 border-purple-500/30 shadow-glow-accent animate-slide-up">
          <CardHeader className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 to-pink-500/10"></div>
            <div className="relative z-10">
              <CardTitle className="flex items-center space-x-3">
                <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/50 animate-float">
                  <Activity className="h-6 w-6 text-white" />
                </div>
                <div>
                  <span className="text-2xl">Trend Comparison</span>
                  <p className="text-sm text-muted-foreground font-normal mt-1">Last 7 days trajectory</p>
                </div>
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="date" 
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                />
                <YAxis tick={{ fontSize: 12 }} label={{ value: 'Trending Score', angle: -90, position: 'insideLeft' }} />
                <Tooltip 
                  labelFormatter={(value) => new Date(value).toLocaleDateString()}
                  formatter={(value: any) => [value.toFixed(1), 'Score']}
                />
                <Legend />
                {selectedForCompare.map((trendId, idx) => {
                  const trend = trendsWithMomentum.find(t => t.id === trendId);
                  return trend ? (
                    <Line
                      key={trendId}
                      type="monotone"
                      dataKey={trend.topic}
                      stroke={COLORS[idx % COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  ) : null;
                })}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Trending Score Chart - CLICKABLE */}
        <Card className="border border-primary/20 shadow-glow hover:shadow-2xl transition-all animate-slide-up">
          <CardHeader className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-primary opacity-10"></div>
            <div className="relative z-10">
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg">
                    <TrendingUp className="h-5 w-5 text-white" />
                  </div>
                  <span className="text-xl">Top 10 Trends by Score</span>
                </div>
                <Badge variant="secondary" className="text-xs">Click bars →</Badge>
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={400}>
              <BarChart 
                data={chartData} 
                layout="vertical"
                onClick={(data) => {
                  if (data && data.activePayload) {
                    handleChartClick(data.activePayload[0].payload);
                  }
                }}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <defs>
                  <linearGradient id="barGradient" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.8} />
                    <stop offset="50%" stopColor="#8b5cf6" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="#ec4899" stopOpacity={1} />
                  </linearGradient>
                  <linearGradient id="barGradientHover" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#60a5fa" stopOpacity={1} />
                    <stop offset="50%" stopColor="#a78bfa" stopOpacity={1} />
                    <stop offset="100%" stopColor="#f472b6" stopOpacity={1} />
                  </linearGradient>
                  <filter id="barShadow" height="200%">
                    <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#3b82f6" floodOpacity="0.3"/>
                  </filter>
                  <filter id="barGlow" height="200%">
                    <feGaussianBlur in="SourceAlpha" stdDeviation="3"/>
                    <feOffset dx="0" dy="0" result="offsetblur"/>
                    <feComponentTransfer>
                      <feFuncA type="linear" slope="0.8"/>
                    </feComponentTransfer>
                    <feMerge>
                      <feMergeNode/>
                      <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                  </filter>
                </defs>
                <CartesianGrid 
                  strokeDasharray="3 3" 
                  stroke="rgba(148, 163, 184, 0.2)" 
                  horizontal={true}
                  vertical={false}
                />
                <XAxis 
                  type="number" 
                  tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 500 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={{ stroke: '#e2e8f0' }}
                />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  width={110} 
                  tick={{ fill: '#475569', fontSize: 13, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip 
                  cursor={{ fill: 'rgba(99, 102, 241, 0.05)' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      const sentimentEmoji = data.sentiment > 0.2 ? '😊' : data.sentiment < -0.2 ? '😞' : '😐';
                      const sentimentText = data.sentiment > 0.2 ? 'Positive' : data.sentiment < -0.2 ? 'Negative' : 'Neutral';
                      const sentimentColor = data.sentiment > 0.2 ? 'text-emerald-600' : data.sentiment < -0.2 ? 'text-red-600' : 'text-gray-600';
                      
                      return (
                        <div className="bg-card/95 backdrop-blur-sm border-2 border-primary/30 rounded-2xl p-4 shadow-2xl shadow-primary/20 animate-fade-in">
                          <p className="font-bold text-foreground text-lg mb-3 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                            {data.fullName}
                          </p>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-sm text-muted-foreground font-medium">Trending Score:</span>
                              <span className="text-base font-bold text-primary">{data.score}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-sm text-muted-foreground font-medium">Articles:</span>
                              <span className="text-base font-bold text-foreground">{data.articles}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-sm text-muted-foreground font-medium">Sentiment:</span>
                              <span className={`text-base font-bold ${sentimentColor} flex items-center space-x-1`}>
                                <span>{sentimentEmoji}</span>
                                <span>{sentimentText}</span>
                              </span>
                            </div>
                          </div>
                          <div className="mt-3 pt-3 border-t border-border/50 flex items-center justify-center">
                            <p className="text-xs text-primary font-bold flex items-center space-x-1 animate-pulse">
                              <span>Click for full details</span>
                              <ChevronRight className="h-3 w-3" />
                            </p>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar 
                  dataKey="score"
                  cursor="pointer"
                  radius={[0, 8, 8, 0]}
                  maxBarSize={35}
                  animationDuration={800}
                  animationEasing="ease-out"
                >
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill="url(#barGradient)"
                      filter="url(#barShadow)"
                      style={{
                        transition: 'all 0.3s ease',
                      }}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Sentiment Distribution */}
        <Card className="border border-emerald-500/30 shadow-glow-accent hover:shadow-2xl transition-all animate-slide-up" style={{ animationDelay: '0.1s' }}>
          <CardHeader className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 to-green-500/10"></div>
            <div className="relative z-10">
              <CardTitle className="flex items-center space-x-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center shadow-lg shadow-emerald-500/50">
                  <Activity className="h-5 w-5 text-white" />
                </div>
                <span className="text-xl">Sentiment Distribution</span>
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={sentimentData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {sentimentData.map((entry: { name: string; value: number }, index: number) => (
                    <Cell key={`cell-${index}`} fill={SENTIMENT_COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Enhanced Trends List with Momentum & Forecasting */}
      <Card className="border border-indigo-500/30 shadow-glow animate-slide-up">
        <CardHeader className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 to-purple-500/10"></div>
          <div className="relative z-10">
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-500/50">
                  <Zap className="h-5 w-5 text-white" />
                </div>
                <span className="text-xl">All Trending Topics</span>
              </div>
              <Badge className="bg-indigo-100 text-indigo-700 border-indigo-200 text-sm px-3 py-1">
                {filteredTrends.length} trends
              </Badge>
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">
              <p className="text-gray-500">Loading trends...</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTrends.map((trend: any, index: number) => {
                const getTrendIcon = () => {
                  if (trend.sentiment_avg > 0.2) return <TrendingUp className="h-5 w-5 text-green-500" />;
                  if (trend.sentiment_avg < -0.2) return <TrendingDown className="h-5 w-5 text-red-500" />;
                  return <Minus className="h-5 w-5 text-gray-500" />;
                };

                const getSentimentBadge = () => {
                  if (trend.sentiment_avg > 0.2) return <Badge variant="success">Positive</Badge>;
                  if (trend.sentiment_avg < -0.2) return <Badge variant="danger">Negative</Badge>;
                  return <Badge variant="default">Neutral</Badge>;
                };

                const getMomentumBadge = () => {
                  if (trend.momentum.status === 'accelerating') {
                    return <Badge className="bg-gradient-to-r from-emerald-500 to-green-500 text-white border-0 shadow-sm font-bold">🚀 Accelerating</Badge>;
                  } else if (trend.momentum.status === 'decelerating') {
                    return <Badge className="bg-gradient-to-r from-orange-500 to-red-500 text-white border-0 shadow-sm font-bold">📉 Slowing</Badge>;
                  }
                  return <Badge className="bg-muted text-muted-foreground border-border font-bold">➡️ Steady</Badge>;
                };

                const getPredictionBadge = () => {
                  if (trend.prediction.prediction === 'surge') {
                    return (
                      <Badge className="bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0 shadow-sm font-bold">
                        ⚡ Surge ({trend.prediction.confidence}%)
                      </Badge>
                    );
                  } else if (trend.prediction.prediction === 'decline') {
                    return (
                      <Badge className="bg-gradient-to-r from-red-500 to-orange-500 text-white border-0 shadow-sm font-bold">
                        ⬇️ Decline ({trend.prediction.confidence}%)
                      </Badge>
                    );
                  }
                  return (
                    <Badge className="bg-gradient-to-r from-blue-500 to-cyan-500 text-white border-0 shadow-sm font-bold">
                      📊 Stable ({trend.prediction.confidence}%)
                    </Badge>
                  );
                };

                const isSelected = selectedForCompare.includes(trend.id);

                return (
                  <div
                    key={trend.id}
                    className={`group relative overflow-hidden border-2 rounded-2xl hover:shadow-2xl transition-all smooth-transition-slow cursor-pointer enhanced-glass ${
                      isSelected 
                        ? 'border-purple-500 bg-purple-500/5 shadow-lg shadow-purple-500/20' 
                        : 'border-border hover:border-primary/50 bg-card/80 hover:-translate-y-1'
                    }`}
                    onClick={() => {
                      if (compareMode) {
                        toggleCompareSelection(trend.id);
                      } else {
                        setSelectedTrend(trend);
                      }
                    }}
                  >
                    {/* Shimmer effect on hover */}
                    <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100"></div>
                    
                    <div className="relative z-10 p-5">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-start space-x-4 flex-1">
                          <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-primary via-accent to-purple-500 text-white font-bold text-lg flex-shrink-0 shadow-lg group-hover:scale-110 transition-transform">
                            #{index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2 mb-3">
                              <h3 className="font-bold text-foreground text-xl group-hover:text-gradient smooth-transition">{trend.topic}</h3>
                              {getTrendIcon()}
                              {trend.isEmerging && (
                                <Badge className="bg-gradient-to-r from-emerald-500 to-green-500 text-white border-0 shadow-lg animate-pulse">✨ NEW</Badge>
                              )}
                              {compareMode && isSelected && (
                                <Badge className="bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0 shadow-lg">✓ Selected</Badge>
                              )}
                            </div>
                            
                            {/* Metrics Row */}
                            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-3 font-medium">
                              <span className="flex items-center space-x-1">
                                <span className="font-bold text-foreground">{trend.article_count}</span>
                                <span>articles</span>
                              </span>
                              <span className="text-border">•</span>
                              <span>Score: <span className="font-bold text-foreground">{trend.trending_score.toFixed(1)}</span></span>
                              <span className="text-border">•</span>
                              <span>Sentiment: <span className="font-bold text-foreground">{trend.sentiment_avg.toFixed(2)}</span></span>
                              <span className="text-border">•</span>
                              <span>Velocity: <span className="font-bold text-foreground">{trend.momentum.velocity}</span> art/hr</span>
                            </div>

                            {/* Badges Row */}
                            <div className="flex flex-wrap gap-2 mb-3">
                              {getSentimentBadge()}
                              {getMomentumBadge()}
                              {getPredictionBadge()}
                            </div>

                            {/* 24h Prediction */}
                            {trend.prediction.prediction !== 'stable' && (
                              <div className="mt-3 bg-gradient-to-r from-primary/10 to-accent/10 border-2 border-primary/30 rounded-xl p-3">
                                <p className="text-sm text-foreground font-medium">
                                  <strong className="text-primary">📈 24h Forecast:</strong> Expected to reach ~{trend.prediction.predictedCount} articles 
                                  <span className="text-muted-foreground"> (currently {trend.article_count})</span>
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <ChevronRight className="h-6 w-6 text-muted-foreground group-hover:text-primary flex-shrink-0 ml-2 transition-colors" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!isLoading && filteredTrends.length === 0 && (
            <div className="text-center py-8">
              <p className="text-gray-500">No trends available for this view</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Trend Modal */}
      {selectedTrend && !compareMode && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedTrend(null)}
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-500 to-purple-500 p-6 text-white">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h2 className="text-2xl font-bold mb-2">{selectedTrend.topic}</h2>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="bg-white/20 px-3 py-1 rounded-full">
                      📰 {selectedTrend.article_count} articles
                    </span>
                    <span className="bg-white/20 px-3 py-1 rounded-full">
                      📊 Score: {selectedTrend.trending_score.toFixed(1)}
                    </span>
                    <span className="bg-white/20 px-3 py-1 rounded-full">
                      {selectedTrend.sentiment_avg > 0.2 ? '😊' : selectedTrend.sentiment_avg < -0.2 ? '😞' : '😐'} 
                      {' '}Sentiment: {selectedTrend.sentiment_avg.toFixed(2)}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedTrend(null)}
                  className="bg-white/20 hover:bg-white/30 rounded-full p-2 transition-colors"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
              {/* Momentum & Forecast Section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div className="border-2 border-green-300 bg-green-50 rounded-xl p-5 shadow-sm">
                  <h3 className="font-bold text-green-900 mb-3 flex items-center space-x-2 text-lg">
                    <Zap className="h-5 w-5" />
                    <span>Momentum Analysis</span>
                  </h3>
                  <div className="space-y-2 text-sm text-gray-800">
                    <p><strong className="text-green-900">Status:</strong> {(selectedTrend as any).momentum?.status || 'N/A'}</p>
                    <p><strong className="text-green-900">Velocity:</strong> {(selectedTrend as any).momentum?.velocity || '0'} articles/hour</p>
                    <p><strong className="text-green-900">Acceleration:</strong> {(selectedTrend as any).momentum?.acceleration || 0} articles</p>
                    <p><strong className="text-green-900">Active Since:</strong> {getHoursSinceFirstSeen(selectedTrend)} hours ago</p>
                  </div>
                </div>

                <div className="border-2 border-purple-300 bg-purple-50 rounded-xl p-5 shadow-sm">
                  <h3 className="font-bold text-purple-900 mb-3 flex items-center space-x-2 text-lg">
                    <Activity className="h-5 w-5" />
                    <span>24-Hour Forecast</span>
                  </h3>
                  <div className="space-y-2 text-sm text-gray-800">
                    <p><strong className="text-purple-900">Prediction:</strong> {(selectedTrend as any).prediction?.prediction || 'surge'}</p>
                    <p><strong className="text-purple-900">Current Count:</strong> {selectedTrend.article_count} articles</p>
                    <p><strong className="text-purple-900">Predicted Count:</strong> ~{(selectedTrend as any).prediction?.predictedCount || selectedTrend.article_count} articles</p>
                    <p><strong className="text-purple-900">Confidence:</strong> {(selectedTrend as any).prediction?.confidence || 50}%</p>
                  </div>
                </div>
              </div>

              {/* Related Articles */}
              <div>
                <h3 className="font-bold text-gray-900 mb-4 text-lg flex items-center space-x-2">
                  <span>Related Articles</span>
                  {!articlesLoading && selectedTrendArticles && (
                    <Badge className="bg-blue-100 text-blue-700 text-xs border-blue-200">
                      {selectedTrendArticles.length} found
                    </Badge>
                  )}
                </h3>
                {articlesLoading ? (
                  <div className="text-center py-12">
                    <div className="inline-flex items-center space-x-3">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                      <p className="text-gray-600">Loading articles...</p>
                    </div>
                  </div>
                ) : selectedTrendArticles && selectedTrendArticles.length > 0 ? (
                  <div className="space-y-3">
                    {selectedTrendArticles.map((article) => {
                      const analysis = article.article_analysis?.[0];
                      return (
                        <a
                          key={article.id}
                          href={article.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block border-2 border-gray-200 bg-white rounded-xl p-5 hover:shadow-xl hover:border-blue-400 transition-all smooth-transition hover:-translate-y-1"
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="font-bold text-gray-900 flex-1 group-hover:text-blue-600 transition-colors text-base leading-tight">
                              {article.title}
                            </h4>
                            {analysis && (
                              <Badge className={
                                analysis.sentiment === 'positive' ? 'bg-gradient-to-r from-emerald-500 to-green-500 text-white border-0 font-semibold ml-3 flex-shrink-0' :
                                analysis.sentiment === 'negative' ? 'bg-gradient-to-r from-red-500 to-orange-500 text-white border-0 font-semibold ml-3 flex-shrink-0' :
                                'bg-gray-200 text-gray-700 font-semibold ml-3 flex-shrink-0'
                              }>
                                {analysis.sentiment}
                              </Badge>
                            )}
                          </div>
                          {analysis?.summary && (
                            <p className="text-sm text-gray-700 mb-3 line-clamp-2 leading-relaxed">{analysis.summary}</p>
                          )}
                          <div className="flex items-center justify-between text-xs pt-3 border-t border-gray-100">
                            <span className="text-gray-600 font-semibold">{article.source}</span>
                            <span className="text-gray-500">{formatDate(article.published_at)}</span>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-xl bg-gray-50">
                    <p className="text-gray-700 font-semibold mb-2">No articles found with this theme</p>
                    <p className="text-xs text-gray-500">This trend may have been detected from entity mentions</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
