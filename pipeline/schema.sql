-- News Intelligence Platform Database Schema
-- Run this in your Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: articles
CREATE TABLE IF NOT EXISTS articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  content TEXT,
  url TEXT UNIQUE NOT NULL,
  source VARCHAR(100) NOT NULL,
  author VARCHAR(255),
  published_at TIMESTAMP NOT NULL,
  fetched_at TIMESTAMP DEFAULT NOW(),
  analyzed_at TIMESTAMP,
  image_url TEXT,
  category VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_articles_source ON articles(source);
CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category);
CREATE INDEX IF NOT EXISTS idx_articles_analyzed ON articles(analyzed_at) WHERE analyzed_at IS NULL;

-- Table: article_analysis
CREATE TABLE IF NOT EXISTS article_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID REFERENCES articles(id) ON DELETE CASCADE,
  sentiment VARCHAR(20) NOT NULL,
  sentiment_score DECIMAL(3,2),
  themes JSONB,
  key_points TEXT[],
  summary TEXT,
  analyzed_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(article_id)
);

CREATE INDEX IF NOT EXISTS idx_analysis_sentiment ON article_analysis(sentiment);
CREATE INDEX IF NOT EXISTS idx_analysis_article ON article_analysis(article_id);

-- Table: entities
CREATE TABLE IF NOT EXISTS entities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID REFERENCES articles(id) ON DELETE CASCADE,
  entity_type VARCHAR(50) NOT NULL,
  entity_name VARCHAR(255) NOT NULL,
  relevance_score DECIMAL(3,2),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entities_article ON entities(article_id);
CREATE INDEX IF NOT EXISTS idx_entities_name ON entities(entity_name);
CREATE INDEX IF NOT EXISTS idx_entities_type ON entities(entity_type);
CREATE UNIQUE INDEX IF NOT EXISTS idx_entities_article_entity ON entities(article_id, entity_name, entity_type);

-- Table: trends
CREATE TABLE IF NOT EXISTS trends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic VARCHAR(255) NOT NULL,
  article_count INTEGER DEFAULT 1,
  sentiment_avg DECIMAL(3,2),
  first_seen TIMESTAMP DEFAULT NOW(),
  last_updated TIMESTAMP DEFAULT NOW(),
  trending_score DECIMAL(5,2),
  date DATE NOT NULL,
  UNIQUE(topic, date)
);

CREATE INDEX IF NOT EXISTS idx_trends_score ON trends(trending_score DESC);
CREATE INDEX IF NOT EXISTS idx_trends_date ON trends(date DESC);

-- Table: alerts
CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_type VARCHAR(50) NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  severity VARCHAR(20),
  related_articles UUID[],
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  is_read BOOLEAN DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_type ON alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_alerts_read ON alerts(is_read);

-- Table: daily_summaries
CREATE TABLE IF NOT EXISTS daily_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE UNIQUE NOT NULL,
  total_articles INTEGER,
  sentiment_breakdown JSONB,
  top_entities JSONB,
  top_themes JSONB,
  summary_text TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_summaries_date ON daily_summaries(date DESC);

-- Enable Row Level Security (RLS) - Since this is public, we'll allow reads
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE article_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE trends ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_summaries ENABLE ROW LEVEL SECURITY;

-- Create policies for public read access
CREATE POLICY "Public read access" ON articles FOR SELECT USING (true);
CREATE POLICY "Public read access" ON article_analysis FOR SELECT USING (true);
CREATE POLICY "Public read access" ON entities FOR SELECT USING (true);
CREATE POLICY "Public read access" ON trends FOR SELECT USING (true);
CREATE POLICY "Public read access" ON alerts FOR SELECT USING (true);
CREATE POLICY "Public read access" ON daily_summaries FOR SELECT USING (true);

-- Function to clean up old articles (30 days)
CREATE OR REPLACE FUNCTION cleanup_old_articles()
RETURNS void AS $$
BEGIN
  DELETE FROM articles
  WHERE created_at < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION cleanup_old_articles() TO service_role;

-- Helper: get top entities for the current day
CREATE OR REPLACE FUNCTION get_top_entities_today(limit_count integer DEFAULT 10)
RETURNS TABLE (
  entity_name TEXT,
  entity_type TEXT,
  mention_count BIGINT
) AS $$
  SELECT
    entity_name,
    entity_type,
    COUNT(*)::BIGINT AS mention_count
  FROM entities
  WHERE created_at::date = CURRENT_DATE
  GROUP BY entity_name, entity_type
  ORDER BY COUNT(*) DESC
  LIMIT limit_count;
$$ LANGUAGE sql;

GRANT EXECUTE ON FUNCTION get_top_entities_today(integer) TO anon, authenticated, service_role;

-- Helper: mark alert as read without exposing service key
CREATE OR REPLACE FUNCTION mark_alert_as_read(alert_id uuid)
RETURNS alerts
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_alert alerts;
BEGIN
  UPDATE alerts
  SET is_read = TRUE
  WHERE id = mark_alert_as_read.alert_id
  RETURNING * INTO updated_alert;

  RETURN updated_alert;
END;
$$ LANGUAGE plpgsql;

GRANT EXECUTE ON FUNCTION mark_alert_as_read(uuid) TO anon, authenticated;
