/**
 * TrendDetector - Detects trending topics and themes
 * Analyzes article themes and entities to identify what's trending
 */
import { supabase } from '../utils/supabase.js';
import logger from '../utils/logger.js';

export class TrendDetector {
  /**
   * Detect trends based on themes and entities from last 24 hours
   */
  async detectTrends(timeWindow = '24 hours') {
    try {
      logger.info('Starting trend detection...');

      const now = new Date();
      const windowStart = new Date(now.getTime() - this.parseTimeWindow(timeWindow));

      // Get all analyzed articles from the time window
      // Use all newsletter categories for trend detection
      const newsletterCategories = (process.env.NEWSLETTER_CATEGORIES || 'Global Affairs,Business & Markets,Science & Innovation,Society & Culture,Environment & Climate')
        .split(',')
        .map(c => c.trim())
        .filter(Boolean);

      const { data: articles, error: articlesError } = await supabase
        .from('articles')
        .select('id, title, published_at, category')
        .gte('published_at', windowStart.toISOString())
        .not('analyzed_at', 'is', null)
        .in('category', newsletterCategories);

      if (articlesError) throw articlesError;

      if (!articles || articles.length === 0) {
        logger.info('No articles found for trend detection');
        return [];
      }

      // Get analysis data separately (Supabase join not working)
      const articleIds = articles.map(a => a.id);
      const { data: analyses, error: analysesError } = await supabase
        .from('article_analysis')
        .select('article_id, sentiment_score, themes')
        .in('article_id', articleIds);

      if (analysesError) throw analysesError;

      // Create lookup map for analyses
      const analysisMap = new Map();
      (analyses || []).forEach(analysis => {
        analysisMap.set(analysis.article_id, analysis);
      });

      logger.info(`Analyzing ${articles.length} articles for trends`);

      // Extract and count themes
      const themeData = new Map();

      articles.forEach(article => {
        const analysis = analysisMap.get(article.id);
        if (analysis) {
          const themes = analysis.themes || [];
          const sentimentScore = analysis.sentiment_score || 0;

          themes.forEach(theme => {
            if (!themeData.has(theme)) {
              themeData.set(theme, {
                topic: theme,
                articles: [],
                sentiments: [],
                firstSeen: article.published_at,
                lastUpdated: article.published_at
              });
            }

            const data = themeData.get(theme);
            data.articles.push(article.id);
            data.sentiments.push(sentimentScore);
            data.lastUpdated = article.published_at;
          });
        }
      });

      // Calculate trending scores and prepare data for storage
      const trends = [];
      const today = new Date().toISOString().split('T')[0];

      for (const [topic, data] of themeData) {
        const articleCount = data.articles.length;
        const sentimentAvg = data.sentiments.reduce((a, b) => a + b, 0) / data.sentiments.length;
        const trendingScore = this.calculateTrendingScore(data, windowStart);

        trends.push({
          topic,
          article_count: articleCount,
          sentiment_avg: parseFloat(sentimentAvg.toFixed(2)),
          first_seen: data.firstSeen,
          last_updated: data.lastUpdated,
          trending_score: parseFloat(trendingScore.toFixed(2)),
          date: today
        });
      }

      // Sort by trending score
      trends.sort((a, b) => b.trending_score - a.trending_score);

      logger.info(`Detected ${trends.length} trends`);

      // Store trends in database
      if (trends.length > 0) {
        const { error: upsertError } = await supabase
          .from('trends')
          .upsert(trends, { onConflict: 'topic,date' });

        if (upsertError) {
          logger.error('Error storing trends:', upsertError.message);
        } else {
          logger.info(`Stored ${trends.length} trends`);
        }
      }

      return trends;
    } catch (error) {
      logger.error('Trend detection failed:', error.message);
      throw error;
    }
  }

  /**
   * Calculate trending score based on frequency, recency, and sentiment
   */
  calculateTrendingScore(trendData, windowStart) {
    const { articles, sentiments, lastUpdated } = trendData;

    // Frequency component (60% weight) - higher weight for article count
    const frequency = articles.length;
    const frequencyScore = Math.min(frequency / 5, 1) * 60; // Normalize to 0-60 (lowered denominator for better scaling)

    // Recency component (25% weight)
    const windowDuration = Date.now() - windowStart.getTime();
    const articleAge = Date.now() - new Date(lastUpdated).getTime();
    const recencyScore = Math.max(0, (1 - (articleAge / windowDuration)) * 25); // Normalize to 0-25

    // Sentiment momentum (15% weight)
    // Higher absolute sentiment (positive or negative) indicates stronger reactions
    const avgAbsSentiment = sentiments.reduce((sum, s) => sum + Math.abs(s), 0) / sentiments.length;
    const sentimentScore = avgAbsSentiment * 15; // Normalize to 0-15

    return frequencyScore + recencyScore + sentimentScore;
  }

  /**
   * Parse time window string to milliseconds
   */
  parseTimeWindow(timeWindow) {
    const match = timeWindow.match(/(\d+)\s*(hour|day|week)s?/i);
    if (!match) return 24 * 60 * 60 * 1000; // Default to 24 hours

    const [, amount, unit] = match;
    const multipliers = {
      hour: 60 * 60 * 1000,
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000
    };

    return parseInt(amount) * multipliers[unit.toLowerCase()];
  }

  /**
   * Get top trends for a specific date
   */
  async getTopTrends(date = null, limit = 10) {
    const targetDate = date || new Date().toISOString().split('T')[0];

    const { data: trends, error } = await supabase
      .from('trends')
      .select('*')
      .eq('date', targetDate)
      .order('trending_score', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return trends || [];
  }

  /**
   * Get trend history for a specific topic
   */
  async getTrendHistory(topic, days = 7) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const { data: trends, error } = await supabase
      .from('trends')
      .select('*')
      .eq('topic', topic)
      .gte('date', startDate.toISOString().split('T')[0])
      .order('date', { ascending: true });

    if (error) throw error;
    return trends || [];
  }

  /**
   * Backfill historical trends for the past N days
   * This is useful for populating historical data on first setup
   */
  async backfillHistoricalTrends(days = 7) {
    try {
      logger.info(`Starting historical trend backfill for past ${days} days...`);
      
      const today = new Date();
      const results = [];

      for (let i = 0; i < days; i++) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        const dateStr = date.toISOString().split('T')[0];
        
        logger.info(`Processing trends for ${dateStr}...`);
        
        // Get articles for this specific day
        const dayStart = new Date(dateStr + 'T00:00:00Z');
        const dayEnd = new Date(dateStr + 'T23:59:59Z');
        
        const { data: articles, error: articlesError } = await supabase
          .from('articles')
          .select('id, title, published_at, category')
          .gte('published_at', dayStart.toISOString())
          .lte('published_at', dayEnd.toISOString())
          .not('analyzed_at', 'is', null);

        if (articlesError) {
          logger.error(`Error fetching articles for ${dateStr}:`, articlesError.message);
          continue;
        }

        if (!articles || articles.length === 0) {
          logger.info(`No articles found for ${dateStr}`);
          continue;
        }

        // Get analysis data
        const articleIds = articles.map(a => a.id);
        const { data: analyses, error: analysesError } = await supabase
          .from('article_analysis')
          .select('article_id, sentiment_score, themes')
          .in('article_id', articleIds);

        if (analysesError) {
          logger.error(`Error fetching analyses for ${dateStr}:`, analysesError.message);
          continue;
        }

        // Create lookup map
        const analysisMap = new Map();
        (analyses || []).forEach(analysis => {
          analysisMap.set(analysis.article_id, analysis);
        });

        // Extract themes for this day
        const themeData = new Map();
        articles.forEach(article => {
          const analysis = analysisMap.get(article.id);
          if (analysis) {
            const themes = analysis.themes || [];
            const sentimentScore = analysis.sentiment_score || 0;

            themes.forEach(theme => {
              if (!themeData.has(theme)) {
                themeData.set(theme, {
                  topic: theme,
                  articles: [],
                  sentiments: [],
                  firstSeen: article.published_at,
                  lastUpdated: article.published_at
                });
              }

              const data = themeData.get(theme);
              data.articles.push(article.id);
              data.sentiments.push(sentimentScore);
              data.lastUpdated = article.published_at;
            });
          }
        });

        // Calculate trends for this day
        const trends = [];
        for (const [topic, data] of themeData) {
          const articleCount = data.articles.length;
          const sentimentAvg = data.sentiments.reduce((a, b) => a + b, 0) / data.sentiments.length;
          const trendingScore = this.calculateTrendingScore(data, dayStart);

          trends.push({
            topic,
            article_count: articleCount,
            sentiment_avg: parseFloat(sentimentAvg.toFixed(2)),
            first_seen: data.firstSeen,
            last_updated: data.lastUpdated,
            trending_score: parseFloat(trendingScore.toFixed(2)),
            date: dateStr
          });
        }

        // Store trends for this day
        if (trends.length > 0) {
          const { error: upsertError } = await supabase
            .from('trends')
            .upsert(trends, { onConflict: 'topic,date' });

          if (upsertError) {
            logger.error(`Error storing trends for ${dateStr}:`, upsertError.message);
          } else {
            logger.info(`Stored ${trends.length} trends for ${dateStr}`);
            results.push({ date: dateStr, count: trends.length });
          }
        }

        // Small delay to avoid overwhelming the database
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      logger.info(`Historical trend backfill complete! Processed ${results.length} days`);
      return results;
    } catch (error) {
      logger.error('Historical trend backfill failed:', error.message);
      throw error;
    }
  }
}
