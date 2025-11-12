-- Category Summaries Table
-- Stores AI-generated executive summaries for each newsletter category

CREATE TABLE IF NOT EXISTS category_summaries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  category TEXT NOT NULL,
  date DATE NOT NULL,
  executive_summary TEXT NOT NULL,
  key_developments TEXT[] NOT NULL DEFAULT '{}',
  market_implications TEXT,
  emerging_themes TEXT[] NOT NULL DEFAULT '{}',
  sentiment_analysis TEXT,
  outlook TEXT,
  article_count INTEGER NOT NULL DEFAULT 0,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Unique constraint: one summary per category per day
  CONSTRAINT category_summaries_category_date_key UNIQUE (category, date)
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_category_summaries_category_date
  ON category_summaries(category, date DESC);

-- Comments
COMMENT ON TABLE category_summaries IS 'AI-generated executive summaries for newsletter categories';
COMMENT ON COLUMN category_summaries.category IS 'Newsletter category name';
COMMENT ON COLUMN category_summaries.date IS 'Date of the summary';
COMMENT ON COLUMN category_summaries.executive_summary IS 'Executive summary paragraph(s)';
COMMENT ON COLUMN category_summaries.key_developments IS 'Array of key developments';
COMMENT ON COLUMN category_summaries.market_implications IS 'Market implications analysis';
COMMENT ON COLUMN category_summaries.emerging_themes IS 'Array of emerging themes';
COMMENT ON COLUMN category_summaries.sentiment_analysis IS 'Sentiment analysis summary';
COMMENT ON COLUMN category_summaries.outlook IS 'Forward-looking outlook';
COMMENT ON COLUMN category_summaries.article_count IS 'Number of articles analyzed';
