/**
 * CategorySummarizer - Generates executive summaries for newsletter categories
 * Provides market intelligence and key insights for each category
 */
import OpenAI from 'openai';
import { supabase } from '../utils/supabase.js';
import logger from '../utils/logger.js';

export class CategorySummarizer {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    this.newsletterCategories = (process.env.NEWSLETTER_CATEGORIES || 'Global Affairs,Business & Markets,Science & Innovation,Society & Culture,Environment & Climate')
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);
  }

  /**
   * Generate a comprehensive summary for a specific category
   */
  async generateCategorySummary(category, timeWindow = '24 hours') {
    try {
      logger.info(`Generating summary for category: ${category}`);

      const windowStart = this.parseTimeWindow(timeWindow);

      // Get articles for this category
      const { data: articles, error: articlesError } = await supabase
        .from('articles')
        .select(`
          id,
          title,
          published_at,
          source,
          article_analysis (
            sentiment,
            sentiment_score,
            summary,
            themes,
            key_points
          )
        `)
        .eq('category', category)
        .gte('published_at', windowStart.toISOString())
        .not('analyzed_at', 'is', null)
        .order('published_at', { ascending: false })
        .limit(50);

      if (articlesError) throw articlesError;

      if (!articles || articles.length === 0) {
        logger.info(`No articles found for category: ${category}`);
        return null;
      }

      logger.info(`Found ${articles.length} articles for ${category}`);

      // Prepare article data for summarization
      const articleSummaries = articles
        .filter(a => a.article_analysis && a.article_analysis[0])
        .map(article => {
          const analysis = article.article_analysis[0];
          return {
            title: article.title,
            summary: analysis.summary,
            sentiment: analysis.sentiment,
            themes: analysis.themes || [],
            key_points: analysis.key_points || [],
            published_at: article.published_at
          };
        });

      if (articleSummaries.length === 0) {
        logger.info(`No analyzed articles for category: ${category}`);
        return null;
      }

      // Generate AI summary
      const prompt = `You are an intelligence analyst preparing a briefing for executives. Analyze the following ${articleSummaries.length} news articles from the "${category}" category and create a comprehensive executive summary.

Articles data:
${JSON.stringify(articleSummaries.slice(0, 30), null, 2)}

Provide a JSON response with the following structure:
{
  "executive_summary": "A 2-3 paragraph executive summary of the key developments and market conditions in this category. Focus on what decision-makers need to know.",
  "key_developments": ["Array of 4-6 most important developments or stories"],
  "market_implications": "1-2 sentences on what this means for businesses/markets/policy",
  "emerging_themes": ["Array of 3-5 emerging themes or patterns"],
  "sentiment_analysis": "Brief assessment of overall sentiment and tone (1-2 sentences)",
  "outlook": "Forward-looking statement about what to watch (1-2 sentences)"
}

Be concise, professional, and focus on actionable intelligence. Avoid speculation.`;

      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.3
      });

      const summary = JSON.parse(response.choices[0].message.content);

      // Store in database
      const today = new Date().toISOString().split('T')[0];
      const { error: upsertError } = await supabase
        .from('category_summaries')
        .upsert({
          category,
          date: today,
          executive_summary: summary.executive_summary,
          key_developments: summary.key_developments,
          market_implications: summary.market_implications,
          emerging_themes: summary.emerging_themes,
          sentiment_analysis: summary.sentiment_analysis,
          outlook: summary.outlook,
          article_count: articleSummaries.length,
          generated_at: new Date().toISOString()
        }, { onConflict: 'category,date' });

      if (upsertError) {
        logger.error(`Error storing summary for ${category}:`, upsertError.message);
        throw upsertError;
      }

      logger.info(`Successfully generated summary for ${category}`);
      return summary;

    } catch (error) {
      logger.error(`Failed to generate summary for ${category}:`, error.message);
      throw error;
    }
  }

  /**
   * Generate summaries for all newsletter categories
   */
  async generateAllCategorySummaries() {
    logger.info('Starting category summary generation...');

    const results = {
      successful: [],
      failed: []
    };

    for (const category of this.newsletterCategories) {
      try {
        await this.generateCategorySummary(category);
        results.successful.push(category);
        logger.info(`✓ Generated summary for: ${category}`);
      } catch (error) {
        results.failed.push(category);
        logger.error(`✗ Failed to generate summary for: ${category}`);
      }

      // Small delay to avoid rate limits
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    logger.info(`Category summaries complete: ${results.successful.length} successful, ${results.failed.length} failed`);

    return results;
  }

  /**
   * Get the latest summary for a category
   */
  async getCategorySummary(category, date = null) {
    const targetDate = date || new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('category_summaries')
      .select('*')
      .eq('category', category)
      .eq('date', targetDate)
      .single();

    if (error && error.code !== 'PGRST116') { // Ignore "no rows" error
      throw error;
    }

    return data;
  }

  /**
   * Parse time window string to ISO date
   */
  parseTimeWindow(timeWindow) {
    const match = timeWindow.match(/(\d+)\s*(hour|day|week)s?/i);
    if (!match) {
      const date = new Date();
      date.setHours(date.getHours() - 24);
      return date;
    }

    const [, amount, unit] = match;
    const date = new Date();

    switch (unit.toLowerCase()) {
      case 'hour':
        date.setHours(date.getHours() - parseInt(amount));
        break;
      case 'day':
        date.setDate(date.getDate() - parseInt(amount));
        break;
      case 'week':
        date.setDate(date.getDate() - (parseInt(amount) * 7));
        break;
    }

    return date;
  }
}
