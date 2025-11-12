export interface Article {
  id: string;
  title: string;
  description: string | null;
  content: string | null;
  url: string;
  source: string;
  author: string | null;
  published_at: string;
  fetched_at: string;
  analyzed_at: string | null;
  image_url: string | null;
  category: string | null;
  created_at: string;
}

export interface ArticleAnalysis {
  id: string;
  article_id: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  sentiment_score: number;
  themes: string[];
  key_points: string[];
  summary: string;
  analyzed_at: string;
}

export interface Entity {
  id: string;
  article_id: string;
  entity_type: string;
  entity_name: string;
  relevance_score: number;
  created_at: string;
}

export interface Trend {
  id: string;
  topic: string;
  article_count: number;
  sentiment_avg: number;
  first_seen: string;
  last_updated: string;
  trending_score: number;
  date: string;
}

export interface Alert {
  id: string;
  alert_type: 'breaking_news' | 'sentiment_shift';
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  related_articles: string[];
  metadata: Record<string, any>;
  created_at: string;
  is_read: boolean;
}

export interface DailySummary {
  id: string;
  date: string;
  total_articles: number;
  sentiment_breakdown: {
    positive: number;
    neutral: number;
    negative: number;
  };
  top_entities: any[];
  top_themes: any[];
  summary_text: string;
  created_at: string;
}

export interface ArticleWithAnalysis extends Article {
  article_analysis?: ArticleAnalysis[];
  entities?: Entity[];
}
