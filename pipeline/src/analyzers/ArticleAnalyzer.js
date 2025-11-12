/**
 * ArticleAnalyzer - Uses OpenAI to analyze articles
 * Extracts: sentiment, themes, entities, key points, summary
 */
import OpenAI from 'openai';
import { supabase } from '../utils/supabase.js';
import logger from '../utils/logger.js';

export class ArticleAnalyzer {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    this.batchSize = parseInt(process.env.BATCH_SIZE || '10');
    this.newsletterCategories = (process.env.NEWSLETTER_CATEGORIES || 'Global Affairs,Business & Markets,Science & Innovation,Society & Culture,Environment & Climate')
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);
  }

  /**
   * Analyze a single article with OpenAI
   */
  async analyzeArticle(article) {
    const categoryList = this.newsletterCategories.join(', ');

    const prompt = `Analyze the following news article and provide a JSON response with the following structure:

{
  "sentiment": "positive" | "negative" | "neutral",
  "sentiment_score": number from -1 to 1 (where -1 is very negative, 0 is neutral, 1 is very positive),
  "themes": array of max 5 theme/topic strings,
  "entities": array of objects with {name: string, type: "PERSON" | "ORGANIZATION" | "LOCATION" | "EVENT", relevance_score: number 0-1},
  "key_points": array of 3-5 concise key point strings,
  "summary": one-paragraph summary (max 150 words),
  "newsletter_category": one string chosen from [${categoryList}]
}

Article Details:
Title: ${article.title}
Description: ${article.description || 'N/A'}
Content: ${(article.content || article.description || '').substring(0, 3000)}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.3
      });

      const analysis = JSON.parse(response.choices[0].message.content);

      if (!analysis.newsletter_category) {
        analysis.newsletter_category = this.newsletterCategories[0] || 'General';
      }

      return analysis;
    } catch (error) {
      logger.error(`OpenAI analysis error for article ${article.id}:`, error.message);
      throw error;
    }
  }

  /**
   * Analyze article and store results in Supabase
   */
  async analyzeAndStore(article) {
    try {
      logger.debug(`Analyzing article: ${article.id} - ${article.title}`);

      const analysis = await this.analyzeArticle(article);
      const sentimentScore = Number(analysis.sentiment_score ?? 0);
      analysis.sentiment_score = Number.isFinite(sentimentScore)
        ? Math.max(-1, Math.min(1, sentimentScore))
        : 0;

      // Store analysis
      const { error: analysisError } = await supabase
        .from('article_analysis')
        .upsert({
          article_id: article.id,
          sentiment: analysis.sentiment,
          sentiment_score: analysis.sentiment_score,
          themes: analysis.themes,
          key_points: analysis.key_points,
          summary: analysis.summary
        }, { onConflict: 'article_id' });

      if (analysisError) throw analysisError;

      // Store entities
      if (analysis.entities && analysis.entities.length > 0) {
        const entities = analysis.entities.map(e => ({
          article_id: article.id,
          entity_type: e.type,
          entity_name: e.name?.trim() || 'Unknown',
          relevance_score: Number(e.relevance_score ?? 0.5)
        }));

        const { error: entitiesError } = await supabase
          .from('entities')
          .upsert(entities, { onConflict: 'article_id,entity_name,entity_type' });

        if (entitiesError && entitiesError.code !== '23505') { // Ignore duplicate errors
          logger.warn(`Error storing entities for article ${article.id}:`, entitiesError.message);
        }
      }

      // Mark article as analyzed
      const { error: updateError } = await supabase
        .from('articles')
        .update({
          analyzed_at: new Date().toISOString(),
          category: analysis.newsletter_category
        })
        .eq('id', article.id);

      if (updateError) throw updateError;

      logger.debug(`Successfully analyzed article: ${article.id}`);
      return { success: true, article_id: article.id, analysis };
    } catch (error) {
      logger.error(`Failed to analyze article ${article.id}:`, error.message);
      throw error;
    }
  }

  /**
   * Process all unanalyzed articles
   */
  async processUnanalyzedArticles() {
    try {
      // Get articles without analysis
      const { data: articles, error } = await supabase
        .from('articles')
        .select('*')
        .is('analyzed_at', null)
        .order('published_at', { ascending: false })
        .limit(200);

      if (error) throw error;

      if (!articles || articles.length === 0) {
        logger.info('No articles to analyze');
        return { processed: 0, successful: 0, failed: 0 };
      }

      logger.info(`Found ${articles.length} articles to analyze`);

      let successCount = 0;
      let failCount = 0;

      // Process in batches to avoid overwhelming OpenAI API
      for (let i = 0; i < articles.length; i += this.batchSize) {
        const batch = articles.slice(i, i + this.batchSize);
        const batchNum = Math.floor(i / this.batchSize) + 1;

        logger.info(`Processing batch ${batchNum} (${batch.length} articles)...`);

        const results = await Promise.allSettled(
          batch.map(article => this.analyzeAndStore(article))
        );

        const batchSuccess = results.filter(r => r.status === 'fulfilled').length;
        const batchFail = results.filter(r => r.status === 'rejected').length;

        successCount += batchSuccess;
        failCount += batchFail;

        logger.info(`Batch ${batchNum} complete: ${batchSuccess} success, ${batchFail} failed`);

        // Rate limiting: wait 1 second between batches
        if (i + this.batchSize < articles.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      logger.info(`Analysis complete: ${successCount} successful, ${failCount} failed out of ${articles.length} total`);

      return {
        processed: articles.length,
        successful: successCount,
        failed: failCount
      };
    } catch (error) {
      logger.error('Error processing unanalyzed articles:', error.message);
      throw error;
    }
  }

  /**
   * Analyze a specific article by ID (for testing/manual triggers)
   */
  async analyzeArticleById(articleId) {
    const { data: article, error } = await supabase
      .from('articles')
      .select('*')
      .eq('id', articleId)
      .single();

    if (error) throw error;
    if (!article) throw new Error('Article not found');

    return await this.analyzeAndStore(article);
  }
}
