'use client';

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatDate, getSentimentColor, getCategoryColor } from '@/lib/utils';
import { ArticleWithAnalysis, Entity } from '@/types';
import { 
  ArrowLeft, 
  ExternalLink, 
  TrendingUp, 
  Smile,
  Meh,
  Frown,
  Sparkles,
  Newspaper,
  Filter,
  SortAsc,
  Zap
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, useMemo } from 'react';

export default function CategoryPage() {
  const params = useParams();
  const category = decodeURIComponent(params.category as string);
  const [sortBy, setSortBy] = useState<'recent' | 'sentiment'>('recent');
  const [filterSentiment, setFilterSentiment] = useState<'all' | 'positive' | 'neutral' | 'negative'>('all');

  const { data: articles = [], isLoading } = useQuery<ArticleWithAnalysis[]>({
    queryKey: ['category-articles', category],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('articles')
        .select(`
          *,
          article_analysis (
            sentiment,
            sentiment_score,
            summary,
            themes,
            key_points
          ),
          entities (
            entity_name,
            entity_type,
            relevance_score
          )
        `)
        .eq('category', category)
        .not('analyzed_at', 'is', null)
        .order('published_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return data || [];
    },
  });

  const { data: categoryStats } = useQuery({
    queryKey: ['category-stats', category],
    queryFn: async () => {
      const { data: analysisData } = await supabase
        .from('article_analysis')
        .select('sentiment, article_id')
        .in('article_id', articles.map(a => a.id));

      const sentiments = { positive: 0, neutral: 0, negative: 0 };
      analysisData?.forEach((item: { sentiment: string }) => {
        if (item.sentiment in sentiments) {
          sentiments[item.sentiment as keyof typeof sentiments]++;
        }
      });

      return {
        total: articles.length,
        sentiments,
      };
    },
    enabled: articles.length > 0,
  });

  const { data: topThemes = [] } = useQuery<Array<{ theme: string; count: number }>>({
    queryKey: ['category-themes', category],
    queryFn: async () => {
      const themeCount = new Map<string, number>();

      articles.forEach(article => {
        const analysis = article.article_analysis?.[0];
        if (analysis?.themes) {
          analysis.themes.forEach((theme: string) => {
            themeCount.set(theme, (themeCount.get(theme) || 0) + 1);
          });
        }
      });

      return Array.from(themeCount.entries())
        .map(([theme, count]) => ({ theme, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    },
    enabled: articles.length > 0,
  });

  const { data: categorySummary } = useQuery({
    queryKey: ['category-summary', category],
    queryFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      const { data, error } = await supabase
        .from('category_summaries')
        .select('*')
        .eq('category', category)
        .eq('date', today)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      return data;
    },
  });

  const totalSentiments = (categoryStats?.sentiments.positive || 0) +
                         (categoryStats?.sentiments.neutral || 0) +
                         (categoryStats?.sentiments.negative || 0);

  // Filter and sort articles
  const filteredAndSortedArticles = useMemo(() => {
    let filtered = [...articles];

    // Filter by sentiment
    if (filterSentiment !== 'all') {
      filtered = filtered.filter(article => {
        const analysis = article.article_analysis?.[0];
        return analysis?.sentiment === filterSentiment;
      });
    }

    // Sort
    if (sortBy === 'sentiment') {
      filtered.sort((a, b) => {
        const aScore = a.article_analysis?.[0]?.sentiment_score || 0;
        const bScore = b.article_analysis?.[0]?.sentiment_score || 0;
        return bScore - aScore;
      });
    } else {
      filtered.sort((a, b) => 
        new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
      );
    }

    return filtered;
  }, [articles, filterSentiment, sortBy]);

  return (
    <div className="space-y-8">
      {/* Beautiful Hero Section */}
      <div className="relative overflow-hidden rounded-3xl">
        {/* Gradient Background */}
        <div className={`absolute inset-0 opacity-90 ${
          category === 'Global Affairs' ? 'bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700' :
          category === 'Business & Markets' ? 'bg-gradient-to-br from-emerald-500 via-green-600 to-teal-700' :
          category === 'Science & Innovation' ? 'bg-gradient-to-br from-purple-500 via-pink-500 to-red-600' :
          category === 'Society & Culture' ? 'bg-gradient-to-br from-amber-500 via-orange-500 to-red-600' :
          category === 'Environment & Climate' ? 'bg-gradient-to-br from-green-600 via-emerald-600 to-teal-700' :
          'bg-gradient-to-br from-blue-500 via-purple-500 to-pink-600'
        }`}></div>
        <div className="absolute inset-0 bg-gradient-radial"></div>
        
        <div className="relative z-10 px-8 py-12 md:px-12 md:py-16">
          <Link
            href="/"
            className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 mb-6 transition-all hover:bg-white/20 text-white font-semibold animate-fade-in"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>
          
          <div className="max-w-4xl">
            <div className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 mb-4 animate-fade-in">
              <Sparkles className="h-4 w-4 text-white" />
              <span className="text-sm font-semibold text-white">Category Analysis</span>
            </div>
            
            <h1 className="text-5xl md:text-7xl font-display font-bold text-white mb-4 tracking-tight leading-tight animate-slide-up">
              {category}
            </h1>
            
            <div className="flex flex-wrap items-center gap-4 animate-fade-in">
              <div className="flex items-center space-x-3 px-6 py-3 rounded-full bg-white/10 backdrop-blur-sm border border-white/30 shadow-lg">
                <Newspaper className="h-5 w-5 text-white" />
                <span className="text-lg font-bold text-white">{categoryStats?.total || 0}</span>
                <span className="text-sm text-white/80">articles analyzed</span>
              </div>
              <div className={`px-6 py-3 rounded-full ${getCategoryColor(category)} border border-white/30 shadow-lg backdrop-blur-sm font-bold text-white`}>
                Updated Today
              </div>
            </div>
          </div>
        </div>
        
        <div className="absolute top-10 right-10 w-72 h-72 bg-white/10 rounded-full blur-3xl animate-pulse-slow"></div>
        <div className="absolute bottom-10 right-40 w-96 h-96 bg-white/5 rounded-full blur-3xl animate-pulse-slow" style={{ animationDelay: '1s' }}></div>
      </div>

      {/* Sentiment Stats - Beautiful Modern Design */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in">
        <Card className="border-2 border-emerald-500/30 shadow-glow-accent hover:shadow-xl transition-all hover:-translate-y-1 bg-gradient-to-br from-emerald-500/5 to-green-500/5">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide mb-2">Positive Sentiment</p>
                <p className="text-5xl font-display font-bold text-emerald-600">
                  {totalSentiments > 0
                    ? Math.round((categoryStats?.sentiments.positive || 0) / totalSentiments * 100)
                    : 0}%
                </p>
                <p className="text-sm text-muted-foreground mt-2 font-medium">
                  {categoryStats?.sentiments.positive || 0} articles
                </p>
              </div>
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center shadow-lg shadow-emerald-500/50 animate-float">
                <Smile className="h-8 w-8 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 border-gray-500/30 shadow-glow hover:shadow-xl transition-all hover:-translate-y-1 bg-gradient-to-br from-gray-500/5 to-gray-600/5">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide mb-2">Neutral Sentiment</p>
                <p className="text-5xl font-display font-bold text-gray-600">
                  {totalSentiments > 0
                    ? Math.round((categoryStats?.sentiments.neutral || 0) / totalSentiments * 100)
                    : 0}%
                </p>
                <p className="text-sm text-muted-foreground mt-2 font-medium">
                  {categoryStats?.sentiments.neutral || 0} articles
                </p>
              </div>
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-gray-500 to-gray-600 flex items-center justify-center shadow-lg shadow-gray-500/50 animate-float" style={{ animationDelay: '0.2s' }}>
                <Meh className="h-8 w-8 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-2 border-red-500/30 shadow-glow-accent hover:shadow-xl transition-all hover:-translate-y-1 bg-gradient-to-br from-red-500/5 to-red-600/5">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-wide mb-2">Negative Sentiment</p>
                <p className="text-5xl font-display font-bold text-red-600">
                  {totalSentiments > 0
                    ? Math.round((categoryStats?.sentiments.negative || 0) / totalSentiments * 100)
                    : 0}%
                </p>
                <p className="text-sm text-muted-foreground mt-2 font-medium">
                  {categoryStats?.sentiments.negative || 0} articles
                </p>
              </div>
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow-lg shadow-red-500/50 animate-float" style={{ animationDelay: '0.4s' }}>
                <Frown className="h-8 w-8 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* AI-Generated Category Summary */}
      {categorySummary && (
        <Card className="border-2 border-indigo-500/30 shadow-glow animate-slide-up">
          <CardHeader className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 to-purple-500/10"></div>
            <div className="relative z-10">
              <CardTitle className="flex items-center space-x-3">
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-indigo-500/50 animate-float">
                  <Sparkles className="h-7 w-7 text-white" />
                </div>
                <div>
                  <span className="text-3xl">Intelligence Summary</span>
                  <p className="text-sm text-muted-foreground font-normal mt-1">AI-generated analysis & insights</p>
                </div>
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-8 space-y-6">
            {/* Executive Summary */}
            <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/10 rounded-2xl p-6 border-2 border-indigo-500/30 shadow-lg">
              <div className="flex items-center space-x-2 mb-4">
                <Zap className="h-5 w-5 text-indigo-600" />
                <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-wide">Executive Summary</h3>
              </div>
              <p className="text-foreground leading-relaxed text-lg">{categorySummary.executive_summary}</p>
            </div>

            {/* Key Developments */}
            {categorySummary.key_developments && categorySummary.key_developments.length > 0 && (
              <div className="bg-card/50 rounded-2xl p-6 border-2 border-border">
                <h3 className="text-sm font-bold text-foreground mb-4 uppercase tracking-wide flex items-center">
                  <TrendingUp className="h-4 w-4 mr-2" />
                  Key Developments
                </h3>
                <ul className="space-y-3">
                  {categorySummary.key_developments.map((development: string, idx: number) => (
                    <li key={idx} className="flex items-start">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 text-white font-bold text-sm mr-3 flex-shrink-0 shadow-lg">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed text-foreground pt-1">{development}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Market Implications */}
              {categorySummary.market_implications && (
                <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 rounded-2xl p-5 border-2 border-amber-500/30 shadow-lg">
                  <h3 className="text-xs font-bold text-amber-900 mb-3 uppercase tracking-wide flex items-center">
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                    Market Implications
                  </h3>
                  <p className="text-foreground leading-relaxed">{categorySummary.market_implications}</p>
                </div>
              )}

              {/* Sentiment Analysis */}
              {categorySummary.sentiment_analysis && (
                <div className="bg-gradient-to-br from-blue-500/10 to-cyan-500/10 rounded-2xl p-5 border-2 border-blue-500/30 shadow-lg">
                  <h3 className="text-xs font-bold text-blue-900 mb-3 uppercase tracking-wide flex items-center">
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    Sentiment Analysis
                  </h3>
                  <p className="text-foreground leading-relaxed">{categorySummary.sentiment_analysis}</p>
                </div>
              )}
            </div>

            {/* Emerging Themes */}
            {categorySummary.emerging_themes && categorySummary.emerging_themes.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-foreground mb-3 uppercase tracking-wide flex items-center">
                  <Sparkles className="h-4 w-4 mr-2" />
                  Emerging Themes
                </h3>
                <div className="flex flex-wrap gap-3">
                  {categorySummary.emerging_themes.map((theme: string, idx: number) => (
                    <Badge key={idx} className="bg-purple-500/10 text-purple-600 border-purple-500/30 text-sm px-4 py-2 font-semibold shadow-sm">
                      {theme}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Outlook */}
            {categorySummary.outlook && (
              <div className="bg-gradient-to-br from-emerald-500/10 to-green-500/10 rounded-2xl p-5 border-l-4 border-emerald-500 shadow-lg">
                <h3 className="text-xs font-bold text-emerald-900 mb-3 uppercase tracking-wide flex items-center">
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  Outlook & Watch Points
                </h3>
                <p className="text-foreground leading-relaxed">{categorySummary.outlook}</p>
              </div>
            )}

            <div className="pt-4 border-t border-border/50">
              <p className="text-sm text-muted-foreground font-medium flex items-center">
                <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Based on analysis of {categorySummary.article_count} articles
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Top Themes */}
      {topThemes.length > 0 && (
        <Card className="border-2 border-purple-500/30 shadow-glow-accent animate-slide-up">
          <CardHeader className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 to-pink-500/10"></div>
            <div className="relative z-10">
              <CardTitle className="flex items-center space-x-3">
                <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/50 animate-float">
                  <TrendingUp className="h-6 w-6 text-white" />
                </div>
                <div>
                  <span className="text-2xl">Top Themes</span>
                  <p className="text-sm text-muted-foreground font-normal mt-1">Most discussed topics</p>
                </div>
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-6">
            <div className="flex flex-wrap gap-3">
              {topThemes.map(({ theme, count }) => (
                <Badge key={theme} className="bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0 text-sm px-4 py-2 font-bold shadow-lg hover:shadow-xl transition-all hover:scale-105">
                  {theme} · {count}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters & Sorting */}
      <Card className="border-2 border-primary/20 shadow-glow animate-fade-in">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center space-x-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-bold text-foreground">Filter & Sort:</span>
              </div>
              
              <select
                value={filterSentiment}
                onChange={(e) => setFilterSentiment(e.target.value as any)}
                className="px-4 py-2 rounded-lg border-2 border-border bg-card text-foreground font-semibold text-sm hover:border-primary transition-colors cursor-pointer"
              >
                <option value="all">All Sentiments</option>
                <option value="positive">😊 Positive</option>
                <option value="neutral">😐 Neutral</option>
                <option value="negative">😞 Negative</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-4 py-2 rounded-lg border-2 border-border bg-card text-foreground font-semibold text-sm hover:border-primary transition-colors cursor-pointer"
              >
                <option value="recent">🕐 Most Recent</option>
                <option value="sentiment">📊 By Sentiment</option>
              </select>
            </div>

            <Badge className="bg-muted text-foreground border-border text-sm px-4 py-2">
              {filteredAndSortedArticles.length} articles
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Articles */}
      <div>
        <h2 className="text-3xl font-display font-bold text-foreground mb-6 flex items-center">
          <Newspaper className="h-8 w-8 mr-3 text-primary" />
          Articles
        </h2>
        {isLoading ? (
          <div className="text-center py-20">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4 animate-pulse">
              <Newspaper className="h-8 w-8 text-primary" />
            </div>
            <p className="text-muted-foreground text-lg font-medium">Loading articles...</p>
          </div>
        ) : (
          <div className="space-y-5">
            {filteredAndSortedArticles.map((article: ArticleWithAnalysis) => {
              const analysis = article.article_analysis?.[0];
              const topEntities = (article.entities?.slice(0, 3) || []) as Entity[];

              return (
                <Card key={article.id} className="group relative overflow-hidden border-2 border-border hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/20 transition-all smooth-transition hover:-translate-y-1 bg-card/80 enhanced-glass">
                  {/* Shimmer effect */}
                  <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100"></div>
                  
                  <CardContent className="relative z-10 p-6 space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-xs font-semibold shadow-sm">
                          {article.source}
                        </Badge>
                        <span className="text-xs text-muted-foreground font-medium">
                          {formatDate(article.published_at)}
                        </span>
                      </div>
                      {analysis && (
                        <Badge className={`${getSentimentColor(analysis.sentiment)} font-semibold shadow-sm`}>
                          {analysis.sentiment}
                        </Badge>
                      )}
                    </div>

                    {/* Title & Summary */}
                    <div>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group/link"
                      >
                        <h3 className="text-2xl font-bold text-foreground mb-3 group-hover/link:text-gradient smooth-transition leading-tight">
                          {article.title}
                        </h3>
                      </a>
                      {analysis?.summary && (
                        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
                          {analysis.summary}
                        </p>
                      )}
                    </div>

                    {/* Key Points */}
                    {analysis?.key_points && analysis.key_points.length > 0 && (
                        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                        <p className="text-xs font-bold text-primary mb-3 uppercase tracking-wide flex items-center">
                          <Zap className="h-3 w-3 mr-1" />
                          Key Insights
                        </p>
                        <ul className="space-y-2">
                          {analysis.key_points.map((point: string, idx: number) => (
                            <li key={`${article.id}-point-${idx}`} className="text-sm text-foreground flex items-start leading-relaxed">
                              <span className="mr-2 text-primary font-bold">•</span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Footer: Themes & Entities */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/50">
                      <div className="flex flex-wrap gap-2">
                        {analysis?.themes?.slice(0, 3).map((theme: string, idx: number) => (
                          <Badge key={`${article.id}-theme-${idx}`} className="bg-purple-500/10 text-purple-600 border-purple-500/30 text-xs font-semibold shadow-sm">
                            {theme}
                          </Badge>
                        ))}
                        {topEntities.map((entity: Entity, idx: number) => (
                          <Badge key={`${article.id}-entity-${idx}`} variant="secondary" className="text-xs font-semibold shadow-sm">
                            {entity.entity_name}
                          </Badge>
                        ))}
                      </div>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-1 text-xs text-primary group-hover:text-accent smooth-transition font-bold hover:underline"
                      >
                        <span>Read Full Article</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {!isLoading && filteredAndSortedArticles.length === 0 && (
          <Card className="border-2 border-dashed border-border">
            <CardContent className="p-16">
              <div className="text-center">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-muted mb-6">
                  <Newspaper className="h-10 w-10 text-muted-foreground" />
                </div>
                <h3 className="text-2xl font-bold text-foreground mb-2">No articles found</h3>
                <p className="text-muted-foreground text-lg mb-6">
                  {filterSentiment !== 'all' 
                    ? 'Try adjusting your filters to see more articles'
                    : 'No articles found in this category'}
                </p>
                {filterSentiment !== 'all' && (
                  <button
                    onClick={() => setFilterSentiment('all')}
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
    </div>
  );
}
