'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Users, Building2, MapPin, Calendar, X, ExternalLink } from 'lucide-react';
import { formatDate } from '@/lib/utils';

interface EntityData {
  entity_name: string;
  entity_type: string;
  mention_count: number;
  avg_sentiment: number;
}

interface Article {
  id: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  article_analysis?: Array<{
    sentiment: string;
    sentiment_score: number;
    summary: string;
  }>;
}

export default function EntitiesPage() {
  const [selectedEntity, setSelectedEntity] = useState<EntityData | null>(null);
  
  const { data: entities, isLoading } = useQuery<EntityData[]>({
    queryKey: ['entities'],
    queryFn: async () => {
      // Get all entities
      const { data: entitiesData, error: entitiesError } = await supabase
        .from('entities')
        .select('entity_name, entity_type, article_id');

      if (entitiesError) throw entitiesError;

      // Get all article analyses
      const articleIds = [...new Set(entitiesData?.map(e => e.article_id) || [])];
      
      const { data: analysesData, error: analysesError } = await supabase
        .from('article_analysis')
        .select('article_id, sentiment_score')
        .in('article_id', articleIds);

      if (analysesError) throw analysesError;

      // Create a map of article_id to sentiment_score
      const sentimentMap = new Map<string, number>();
      analysesData?.forEach(analysis => {
        const score = Number(analysis.sentiment_score ?? 0);
        if (Number.isFinite(score)) {
          sentimentMap.set(analysis.article_id, score);
        }
      });

      // Aggregate data by entity
      const entityMap = new Map<string, EntityData>();

      entitiesData?.forEach((entity: any) => {
        const key = `${entity.entity_name}:${entity.entity_type}`;
        const sentimentScore = sentimentMap.get(entity.article_id) ?? 0;

        if (!entityMap.has(key)) {
          entityMap.set(key, {
            entity_name: entity.entity_name,
            entity_type: entity.entity_type,
            mention_count: 0,
            avg_sentiment: 0,
          });
        }

        const current = entityMap.get(key)!;
        current.mention_count++;
        current.avg_sentiment += sentimentScore;
      });

      // Calculate averages and sort
      const result = Array.from(entityMap.values())
        .map(e => ({
          ...e,
          avg_sentiment: e.mention_count > 0 ? e.avg_sentiment / e.mention_count : 0,
        }))
        .sort((a, b) => b.mention_count - a.mention_count)
        .slice(0, 50);

      return result;
    },
  });

  // Fetch articles for selected entity
  const { data: entityArticles, isLoading: articlesLoading } = useQuery<Article[]>({
    queryKey: ['entity-articles', selectedEntity?.entity_name, selectedEntity?.entity_type],
    queryFn: async () => {
      if (!selectedEntity) return [];
      
      // Get entity IDs that match this name and type
      const { data: entityData, error: entityError } = await supabase
        .from('entities')
        .select('article_id')
        .eq('entity_name', selectedEntity.entity_name)
        .eq('entity_type', selectedEntity.entity_type);
        
      if (entityError) throw entityError;
      
      const articleIds = entityData.map(e => e.article_id);
      if (articleIds.length === 0) return [];
      
      // Get the articles
      const { data, error } = await supabase
        .from('articles')
        .select(`
          *,
          article_analysis (
            sentiment,
            sentiment_score,
            summary
          )
        `)
        .in('id', articleIds)
        .order('published_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedEntity,
  });

  const getEntityIcon = (type: string) => {
    switch (type) {
      case 'PERSON':
        return <Users className="h-5 w-5" />;
      case 'ORGANIZATION':
        return <Building2 className="h-5 w-5" />;
      case 'LOCATION':
        return <MapPin className="h-5 w-5" />;
      case 'EVENT':
        return <Calendar className="h-5 w-5" />;
      default:
        return <Users className="h-5 w-5" />;
    }
  };

  const getEntityTypeColor = (type: string) => {
    switch (type) {
      case 'PERSON':
        return 'text-blue-600 bg-gradient-to-br from-blue-100 to-cyan-100 border-2 border-blue-200';
      case 'ORGANIZATION':
        return 'text-purple-600 bg-gradient-to-br from-purple-100 to-pink-100 border-2 border-purple-200';
      case 'LOCATION':
        return 'text-emerald-600 bg-gradient-to-br from-emerald-100 to-teal-100 border-2 border-emerald-200';
      case 'EVENT':
        return 'text-orange-600 bg-gradient-to-br from-orange-100 to-amber-100 border-2 border-orange-200';
      default:
        return 'text-gray-600 bg-gradient-to-br from-gray-100 to-slate-100 border-2 border-gray-200';
    }
  };

  const getSentimentBadge = (sentiment: number) => {
    if (sentiment > 0.2) return <Badge variant="success">Positive</Badge>;
    if (sentiment < -0.2) return <Badge variant="danger">Negative</Badge>;
    return <Badge variant="default">Neutral</Badge>;
  };

  // Group by entity type
  const groupedEntities = entities?.reduce((acc, entity) => {
    if (!acc[entity.entity_type]) {
      acc[entity.entity_type] = [];
    }
    acc[entity.entity_type].push(entity);
    return acc;
  }, {} as Record<string, EntityData[]>);

  const entityTypes = Object.keys(groupedEntities || {});

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl">
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 opacity-90"></div>
        <div className="absolute inset-0 bg-gradient-radial"></div>
        
        <div className="relative z-10 px-8 py-12">
          <div className="flex items-center space-x-3 mb-4">
            <div className="h-14 w-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Users className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-white">Entity Analysis</h1>
              <p className="text-emerald-100 mt-1">Track mentions and sentiment for people, organizations, and locations</p>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {entityTypes.map(type => (
          <Card key={type} className="group hover:shadow-xl transition-all smooth-transition hover:-translate-y-1 border-2 border-border hover:border-primary/50">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground font-medium mb-1">{type.replace('_', ' ')}</p>
                  <p className="text-3xl font-bold text-foreground">
                    {groupedEntities?.[type]?.length || 0}
                  </p>
                </div>
                <div className={`p-4 rounded-xl ${getEntityTypeColor(type)} shadow-lg group-hover:scale-110 transition-transform`}>
                  {getEntityIcon(type)}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Entities by Type */}
      {isLoading ? (
        <div className="text-center py-16">
          <div className="inline-flex items-center space-x-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            <p className="text-muted-foreground text-lg">Loading entities...</p>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {entityTypes.map(type => (
            <Card key={type} className="border-2 border-border shadow-glow-accent overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-card to-muted/30 border-b-2 border-border">
                <CardTitle className="flex items-center space-x-3">
                  <div className={`p-3 rounded-xl ${getEntityTypeColor(type)} shadow-lg`}>
                    {getEntityIcon(type)}
                  </div>
                  <div className="flex-1">
                    <span className="text-2xl font-bold text-foreground">
                      {type.replace('_', ' ')}S
                    </span>
                    <p className="text-sm text-muted-foreground font-normal mt-0.5">
                      {groupedEntities?.[type]?.length || 0} entities tracked
                    </p>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groupedEntities?.[type]?.map((entity, index) => (
                    <div
                      key={`${entity.entity_name}-${index}`}
                      onClick={() => setSelectedEntity(entity)}
                      className="group relative overflow-hidden border-2 border-border rounded-xl p-5 hover:border-primary/50 hover:shadow-xl hover:-translate-y-1 transition-all smooth-transition bg-card/50 enhanced-glass cursor-pointer"
                    >
                      {/* Shimmer effect */}
                      <div className="absolute inset-0 shimmer opacity-0 group-hover:opacity-100"></div>
                      
                      <div className="relative z-10">
                        <div className="flex items-start justify-between mb-3">
                          <h3 className="font-bold text-foreground flex-1 text-lg group-hover:text-primary transition-colors">
                            {entity.entity_name}
                          </h3>
                          {getSentimentBadge(entity.avg_sentiment)}
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center space-x-2">
                            <Badge variant="secondary" className="text-xs font-bold">
                              {entity.mention_count} mention{entity.mention_count !== 1 ? 's' : ''}
                            </Badge>
                          </div>
                          <span className="text-muted-foreground font-medium">
                            {entity.avg_sentiment > 0 ? '📈' : entity.avg_sentiment < 0 ? '📉' : '➡️'}
                            {' '}
                            {entity.avg_sentiment.toFixed(2)}
                          </span>
                        </div>
                        <p className="text-xs text-primary font-semibold mt-3 flex items-center space-x-1">
                          <span>Click to see articles</span>
                          <span>→</span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && (!entities || entities.length === 0) && (
        <Card className="border-2 border-dashed border-border">
          <CardContent className="p-16">
            <div className="text-center">
              <div className="h-24 w-24 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-6">
                <Users className="h-12 w-12 text-muted-foreground" />
              </div>
              <p className="text-foreground text-xl font-bold mb-2">No entities found</p>
              <p className="text-muted-foreground">
                Entities will appear here after articles are analyzed
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Entity Details Modal */}
      {selectedEntity && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setSelectedEntity(null)}
        >
          <div 
            className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 p-6 text-white relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-radial opacity-50"></div>
              
              <div className="relative z-10 flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-3">
                    <div className={`p-3 rounded-xl ${getEntityTypeColor(selectedEntity.entity_type)} shadow-lg`}>
                      {getEntityIcon(selectedEntity.entity_type)}
                    </div>
                    <div>
                      <h2 className="text-3xl font-bold">{selectedEntity.entity_name}</h2>
                      <p className="text-blue-100 text-sm mt-1">
                        {selectedEntity.entity_type.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap gap-3 mt-4">
                    <Badge className="bg-white/20 text-white border-0 text-sm px-3 py-1">
                      📰 {selectedEntity.mention_count} mentions
                    </Badge>
                    <Badge className={
                      selectedEntity.avg_sentiment > 0.2 
                        ? 'bg-emerald-500 text-white border-0 text-sm px-3 py-1' 
                        : selectedEntity.avg_sentiment < -0.2 
                        ? 'bg-red-500 text-white border-0 text-sm px-3 py-1' 
                        : 'bg-gray-500 text-white border-0 text-sm px-3 py-1'
                    }>
                      {selectedEntity.avg_sentiment > 0.2 ? '😊' : selectedEntity.avg_sentiment < -0.2 ? '😞' : '😐'}
                      {' '}Sentiment: {selectedEntity.avg_sentiment.toFixed(2)}
                    </Badge>
                  </div>
                </div>
                
                <button
                  onClick={() => setSelectedEntity(null)}
                  className="text-white/80 hover:text-white hover:bg-white/20 rounded-full p-2 transition-all"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
              <h3 className="font-bold text-gray-900 mb-4 text-lg flex items-center space-x-2">
                <span>Related Articles</span>
                {!articlesLoading && entityArticles && (
                  <Badge className="bg-blue-100 text-blue-700 text-xs border-blue-200">
                    {entityArticles.length} found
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
              ) : entityArticles && entityArticles.length > 0 ? (
                <div className="space-y-3">
                  {entityArticles.map((article) => {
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
                  <p className="text-gray-700 font-semibold mb-2">No articles found</p>
                  <p className="text-xs text-gray-500">This entity may have been detected but not tagged in articles</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
