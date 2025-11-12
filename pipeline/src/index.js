/**
 * News Intelligence Pipeline Orchestrator
 * Main entry point for the processing pipeline
 */
import cron from 'node-cron';
import dotenv from 'dotenv';
import { NewsFetcher } from './fetchers/NewsFetcher.js';
import { ArticleAnalyzer } from './analyzers/ArticleAnalyzer.js';
import { CategorySummarizer } from './analyzers/CategorySummarizer.js';
import { TrendDetector } from './detectors/TrendDetector.js';
import { AlertSystem } from './detectors/AlertSystem.js';
import { supabase } from './utils/supabase.js';
import logger from './utils/logger.js';

// Load environment variables
dotenv.config();

class PipelineOrchestrator {
  constructor() {
    this.fetcher = new NewsFetcher();
    this.analyzer = new ArticleAnalyzer();
    this.categorySummarizer = new CategorySummarizer();
    this.trendDetector = new TrendDetector();
    this.alertSystem = new AlertSystem();
  }

  /**
   * Fetch news from all sources
   */
  async fetchNews() {
    logger.info('=== Starting news fetch job ===');
    try {
      const articles = await this.fetcher.aggregateNews();
      logger.info(`✓ Fetched and stored ${articles.length} new articles`);
      return articles;
    } catch (error) {
      logger.error('✗ News fetch job failed:', error.message);
      throw error;
    }
  }

  /**
   * Analyze unanalyzed articles
   */
  async analyzeArticles() {
    logger.info('=== Starting article analysis job ===');
    try {
      const result = await this.analyzer.processUnanalyzedArticles();
      logger.info(`✓ Analysis complete: ${result.successful}/${result.processed} successful`);
      return result;
    } catch (error) {
      logger.error('✗ Article analysis job failed:', error.message);
      throw error;
    }
  }

  /**
   * Detect trending topics
   */
  async detectTrends() {
    logger.info('=== Starting trend detection job ===');
    try {
      const trends = await this.trendDetector.detectTrends('24 hours');
      logger.info(`✓ Detected ${trends.length} trends`);
      return trends;
    } catch (error) {
      logger.error('✗ Trend detection job failed:', error.message);
      throw error;
    }
  }

  /**
   * Generate category summaries
   */
  async generateCategorySummaries() {
    logger.info('=== Starting category summary generation ===');
    try {
      const result = await this.categorySummarizer.generateAllCategorySummaries();
      logger.info(`✓ Category summaries: ${result.successful.length} successful, ${result.failed.length} failed`);
      return result;
    } catch (error) {
      logger.error('✗ Category summary generation failed:', error.message);
      throw error;
    }
  }

  /**
   * Check for alerts
   */
  async checkAlerts() {
    logger.info('=== Starting alert check job ===');
    try {
      const result = await this.alertSystem.checkForAlerts();
      logger.info(`✓ Alert check complete: ${result.breaking_news} breaking news, ${result.sentiment_shifts} sentiment shifts`);
      return result;
    } catch (error) {
      logger.error('✗ Alert check job failed:', error.message);
      throw error;
    }
  }

  /**
   * Backfill historical trends
   */
  async backfillTrends(days = 7) {
    logger.info(`=== Backfilling historical trends for ${days} days ===`);
    try {
      const result = await this.trendDetector.backfillHistoricalTrends(days);
      logger.info(`✓ Backfill complete: Processed ${result.length} days`);
      return result;
    } catch (error) {
      logger.error('✗ Trend backfill failed:', error.message);
      throw error;
    }
  }

  /**
   * Generate daily summary
   */
  async generateDailySummary() {
    logger.info('=== Generating daily summary ===');
    try {
      const today = new Date().toISOString().split('T')[0];
      const startOfDay = new Date(today + 'T00:00:00Z');
      const endOfDay = new Date(today + 'T23:59:59Z');

      // Get today's articles with analysis
      const { data: articles, error: articlesError } = await supabase
        .from('articles')
        .select(`
          id,
          article_analysis (
            sentiment
          )
        `)
        .gte('published_at', startOfDay.toISOString())
        .lte('published_at', endOfDay.toISOString())
        .not('analyzed_at', 'is', null);

      if (articlesError) throw articlesError;

      // Count sentiments
      const sentimentBreakdown = {
        positive: 0,
        neutral: 0,
        negative: 0
      };

      articles?.forEach(article => {
        const sentiment = article.article_analysis?.[0]?.sentiment;
        if (sentiment) {
          sentimentBreakdown[sentiment]++;
        }
      });

      // Get top entities
      let topEntities = [];
      try {
        const { data: entityData, error: entitiesError } = await supabase
          .rpc('get_top_entities_today', { limit_count: 10 });

        if (entitiesError) throw entitiesError;
        topEntities = entityData || [];
      } catch (entitiesError) {
        logger.warn('Could not fetch top entities for summary:', entitiesError.message);
      }

      // Get top themes from trends
      let topThemes = [];
      try {
        topThemes = await this.trendDetector.getTopTrends(today, 10);
      } catch (trendError) {
        logger.warn('Could not fetch top themes for summary:', trendError.message);
      }

      const summary = {
        date: today,
        total_articles: articles?.length || 0,
        sentiment_breakdown: sentimentBreakdown,
        top_entities: topEntities,
        top_themes: topThemes.map(t => ({
          topic: t.topic,
          count: t.article_count,
          score: t.trending_score
        })),
        summary_text: `Analyzed ${articles?.length || 0} articles today. Top trend: ${topThemes[0]?.topic || 'N/A'}`
      };

      // Store summary
      const { error: summaryError } = await supabase
        .from('daily_summaries')
        .upsert(summary, { onConflict: 'date' });

      if (summaryError) throw summaryError;

      logger.info(`✓ Daily summary generated for ${today}`);
      return summary;
    } catch (error) {
      logger.error('✗ Daily summary generation failed:', error.message);
      // Don't throw - this is not critical
    }
  }

  /**
   * Cleanup old articles (30+ days)
   */
  async cleanupOldArticles() {
    logger.info('=== Cleaning up old articles ===');
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data, error } = await supabase
        .from('articles')
        .delete()
        .lt('created_at', thirtyDaysAgo.toISOString())
        .select();

      if (error) throw error;

      logger.info(`✓ Deleted ${data?.length || 0} old articles`);
      return data?.length || 0;
    } catch (error) {
      logger.error('✗ Cleanup job failed:', error.message);
      throw error;
    }
  }

  /**
   * Run all jobs once (for testing)
   */
  async runOnce() {
    logger.info('Running all jobs once...');

    try {
      await this.fetchNews();
      await new Promise(resolve => setTimeout(resolve, 2000));

      await this.analyzeArticles();
      await new Promise(resolve => setTimeout(resolve, 2000));

      await this.detectTrends();
      await new Promise(resolve => setTimeout(resolve, 2000));

      await this.generateCategorySummaries();
      await new Promise(resolve => setTimeout(resolve, 2000));

      await this.checkAlerts();

      logger.info('✓ All jobs completed successfully');
    } catch (error) {
      logger.error('Job execution failed:', error);
    }
  }

  /**
   * Start all cron jobs
   */
  start() {
    logger.info('🚀 Starting News Intelligence Pipeline...');
    logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
    logger.info(`OpenAI Model: ${process.env.OPENAI_MODEL || 'gpt-4o-mini'}`);

    // Fetch news every 2 hours
    cron.schedule('0 */2 * * *', async () => {
      await this.fetchNews();
    });
    logger.info('✓ Scheduled: News fetch (every 2 hours)');

    // Analyze articles every 3 hours (offset from fetch)
    cron.schedule('30 */3 * * *', async () => {
      await this.analyzeArticles();
    });
    logger.info('✓ Scheduled: Article analysis (every 3 hours)');

    // Detect trends every 6 hours
    cron.schedule('0 */6 * * *', async () => {
      await this.detectTrends();
    });
    logger.info('✓ Scheduled: Trend detection (every 6 hours)');

    // Generate category summaries every 6 hours (offset 30 min from trends)
    cron.schedule('30 */6 * * *', async () => {
      await this.generateCategorySummaries();
    });
    logger.info('✓ Scheduled: Category summaries (every 6 hours)');

    // Check for alerts every 15 minutes
    cron.schedule('*/15 * * * *', async () => {
      await this.checkAlerts();
    });
    logger.info('✓ Scheduled: Alert checks (every 15 minutes)');

    // Generate daily summary at midnight
    cron.schedule('0 0 * * *', async () => {
      await this.generateDailySummary();
    });
    logger.info('✓ Scheduled: Daily summary (midnight)');

    // Cleanup old articles at 1 AM daily
    cron.schedule('0 1 * * *', async () => {
      await this.cleanupOldArticles();
    });
    logger.info('✓ Scheduled: Cleanup (1 AM daily)');

    logger.info('✓ All cron jobs scheduled and running');
    logger.info('Press Ctrl+C to stop');
  }
}

// Main execution
const orchestrator = new PipelineOrchestrator();

// Check command line arguments
const args = process.argv.slice(2);

if (args.includes('--once') || args.includes('-o')) {
  // Run once for testing
  orchestrator.runOnce().then(() => {
    logger.info('Single run complete. Exiting...');
    process.exit(0);
  });
} else if (args.includes('--fetch')) {
  orchestrator.fetchNews().then(() => process.exit(0));
} else if (args.includes('--analyze')) {
  orchestrator.analyzeArticles().then(() => process.exit(0));
} else if (args.includes('--trends')) {
  orchestrator.detectTrends().then(() => process.exit(0));
} else if (args.includes('--summaries')) {
  orchestrator.generateCategorySummaries().then(() => process.exit(0));
} else if (args.includes('--alerts')) {
  orchestrator.checkAlerts().then(() => process.exit(0));
} else if (args.includes('--backfill')) {
  // Backfill historical trends
  const daysIndex = args.indexOf('--backfill') + 1;
  const days = args[daysIndex] && !args[daysIndex].startsWith('--') ? parseInt(args[daysIndex]) : 7;
  orchestrator.backfillTrends(days).then(() => process.exit(0));
} else {
  // Start cron jobs
  orchestrator.start();
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  logger.info('\nShutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  logger.info('\nShutting down gracefully...');
  process.exit(0);
});

export default PipelineOrchestrator;
