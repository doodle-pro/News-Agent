'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { formatDate, getSentimentColor, getCategoryColor } from '@/lib/utils';
import { ArticleWithAnalysis, Entity } from '@/types';
import { Filter, ExternalLink, Newspaper } from 'lucide-react';

export default function ArticlesPage() {
  const [selectedSentiment, setSelectedSentiment] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const { data: allArticles = [], isLoading } = useQuery<ArticleWithAnalysis[]>({
    queryKey: ['articles'],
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
        .not('analyzed_at', 'is', null)
        .order('published_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      return data || [];
    },
  });

  const sources = useMemo(() => {
    const uniqueSources = new Set<string>();
    allArticles.forEach((article: ArticleWithAnalysis) => {
      uniqueSources.add(article.source.split(':')[0]);
    });
    return Array.from(uniqueSources);
  }, [allArticles]);

  const categories = useMemo(() => {
    const uniqueCategories = new Set<string>();
    allArticles.forEach((article: ArticleWithAnalysis) => {
      if (article.category) {
        uniqueCategories.add(article.category);
      }
    });
    return Array.from(uniqueCategories).sort();
  }, [allArticles]);

  const filteredArticles = useMemo(() => {
    return allArticles.filter((article: ArticleWithAnalysis) => {
      const analysis = article.article_analysis?.[0];

      if (selectedSentiment !== 'all' && analysis?.sentiment !== selectedSentiment) {
        return false;
      }

      if (
        selectedSource !== 'all' &&
        !article.source.toLowerCase().includes(selectedSource.toLowerCase())
      ) {
        return false;
      }

      if (selectedCategory !== 'all' && article.category !== selectedCategory) {
        return false;
      }

      return true;
    });
  }, [allArticles, selectedCategory, selectedSentiment, selectedSource]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 opacity-90"></div>
        <div className="absolute inset-0 bg-gradient-radial"></div>
        
        <div className="relative z-10 px-8 py-12">
          <div className="flex items-center space-x-3 mb-4">
            <div className="h-14 w-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Newspaper className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-white">News Articles</h1>
              <p className="text-blue-100 mt-1">Browse and filter analyzed articles</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <Card className="border-2 border-primary/20 shadow-glow">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-end gap-4">
            <div className="flex items-center space-x-3 mb-2 md:mb-0">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                <Filter className="h-5 w-5 text-white" />
              </div>
              <h3 className="text-lg font-bold text-foreground">Filters</h3>
            </div>
            
            <div className="flex flex-wrap gap-4 flex-1">
              <div className="flex-1 min-w-[150px]">
                <label className="block text-sm font-bold text-foreground mb-2">
                  Sentiment
                </label>
                <select
                  value={selectedSentiment}
                  onChange={(e) => setSelectedSentiment(e.target.value)}
                  className="w-full border-2 border-border bg-card text-foreground rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                >
                  <option value="all">All Sentiments</option>
                  <option value="positive">😊 Positive</option>
                  <option value="neutral">😐 Neutral</option>
                  <option value="negative">😞 Negative</option>
                </select>
              </div>

              <div className="flex-1 min-w-[150px]">
                <label className="block text-sm font-bold text-foreground mb-2">
                  Source
                </label>
                <select
                  value={selectedSource}
                  onChange={(e) => setSelectedSource(e.target.value)}
                  className="w-full border-2 border-border bg-card text-foreground rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                >
                  <option value="all">All Sources</option>
                  {sources.map(source => (
                    <option key={source} value={source}>{source}</option>
                  ))}
                </select>
              </div>

              <div className="flex-1 min-w-[200px]">
                <label className="block text-sm font-bold text-foreground mb-2">
                  Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full border-2 border-border bg-card text-foreground rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
                >
                  <option value="all">All Categories</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Badge className="bg-gradient-to-r from-primary to-accent text-white border-0 text-base px-4 py-2 shadow-lg">
                {filteredArticles.length} articles
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Articles Grid */}
      {isLoading ? (
        <div className="text-center py-16">
          <div className="inline-flex items-center space-x-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            <p className="text-muted-foreground text-lg">Loading articles...</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredArticles.map((article: ArticleWithAnalysis) => {
            const analysis = article.article_analysis?.[0];
            const topEntities = (article.entities?.slice(0, 3) || []) as Entity[];

            return (
              <Card key={article.id} className="group relative overflow-hidden border-2 border-border hover:border-primary/50 hover:shadow-2xl transition-all smooth-transition-slow hover:-translate-y-1 enhanced-glass">
                {/* Shimmer effect on hover */}
                <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100"></div>
                
                <CardContent className="relative z-10 p-6">
                  <div className="space-y-4">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-xs font-bold">
                          {article.source}
                        </Badge>
                        {article.category && (
                          <Badge className={`${getCategoryColor(article.category)} text-xs shadow-sm`}>
                            {article.category}
                          </Badge>
                        )}
                      </div>
                      {analysis && (
                        <Badge className={`${getSentimentColor(analysis.sentiment)} font-bold shadow-sm flex-shrink-0`}>
                          {analysis.sentiment === 'positive' ? '😊' : analysis.sentiment === 'negative' ? '😞' : '😐'}
                          {' '}{analysis.sentiment}
                        </Badge>
                      )}
                    </div>

                    {/* Title */}
                    <div>
                      <h3 className="text-xl font-bold text-foreground mb-3 group-hover:text-gradient smooth-transition line-clamp-2">
                        {article.title}
                      </h3>
                      {analysis?.summary && (
                        <p className="text-sm text-muted-foreground line-clamp-3 leading-relaxed">
                          {analysis.summary}
                        </p>
                      )}
                    </div>

                    {/* Key Points */}
                    {analysis?.key_points && analysis.key_points.length > 0 && (
                      <div className="bg-primary/5 border-2 border-primary/20 rounded-xl p-3">
                        <p className="text-xs font-bold text-primary mb-2">💡 KEY INSIGHTS:</p>
                        <ul className="space-y-1.5">
                          {analysis.key_points.slice(0, 2).map((point: string, idx: number) => (
                            <li key={`${article.id}-point-${idx}`} className="text-xs text-foreground flex items-start">
                              <span className="mr-2 text-primary font-bold">•</span>
                              <span className="line-clamp-2 font-medium">{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Themes */}
                    {analysis?.themes && analysis.themes.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {analysis.themes.slice(0, 4).map((theme: string, idx: number) => (
                          <Badge key={`${article.id}-theme-${idx}`} variant="default" className="text-xs font-semibold">
                            {theme}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Entities */}
                    {topEntities.length > 0 && (
                      <div>
                        <p className="text-xs font-bold text-foreground mb-2">🏷️ Entities:</p>
                        <div className="flex flex-wrap gap-2">
                          {topEntities.map((entity: Entity, idx: number) => (
                            <Badge key={`${article.id}-entity-${idx}`} variant="secondary" className="text-xs">
                              {entity.entity_name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Footer */}
                    <div className="flex items-center justify-between pt-3 border-t-2 border-border/50">
                      <p className="text-xs text-muted-foreground font-medium">
                        {formatDate(article.published_at)}
                      </p>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-primary hover:text-accent font-bold flex items-center space-x-1 smooth-transition group/link"
                      >
                        <span>Read Full Article</span>
                        <ExternalLink className="h-3 w-3 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5 transition-transform" />
                      </a>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!isLoading && filteredArticles.length === 0 && (
        <Card className="border-2 border-dashed border-border">
          <CardContent className="text-center py-16">
            <div className="h-20 w-20 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
              <Newspaper className="h-10 w-10 text-muted-foreground" />
            </div>
            <p className="text-foreground text-lg font-semibold mb-2">No articles found</p>
            <p className="text-muted-foreground">Try adjusting your filters to see more results</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
