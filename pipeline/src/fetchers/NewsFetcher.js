/**
 * NewsFetcher - Aggregates news from multiple sources
 * Sources: NewsAPI, The Guardian, RSS Feeds
 */
import axios from 'axios';
import Parser from 'rss-parser';
import { supabase } from '../utils/supabase.js';
import logger from '../utils/logger.js';

const DEFAULT_RSS_FEEDS = [
  // General News & Politics
  'https://feeds.bbci.co.uk/news/world/rss.xml',
  'https://feeds.bbci.co.uk/news/business/rss.xml',
  'https://rss.cnn.com/rss/edition_world.rss',
  'https://www.theguardian.com/world/rss',
  'https://www.aljazeera.com/xml/rss/all.xml',
  'https://feeds.a.dj.com/rss/RSSWorldNews.xml',
  'https://feeds.reuters.com/reuters/businessNews',
  'https://www.cnbc.com/id/100003114/device/rss/rss.html',
  
  // Technology News
  'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml',
  'https://feeds.feedburner.com/TechCrunch/',
  'https://www.theverge.com/rss/index.xml',
  'https://feeds.arstechnica.com/arstechnica/index',
  'https://www.wired.com/feed/rss',
  'https://feeds.feedburner.com/venturebeat/SZYF',
  'https://www.technologyreview.com/feed/',
  'https://www.cnet.com/rss/news/',
  'https://www.zdnet.com/news/rss.xml',
  'https://www.engadget.com/rss.xml',
  'https://techcrunch.com/feed/',
  
  // Business & Startups
  'https://feeds.feedburner.com/businessinsider',
  'https://www.forbes.com/innovation/feed/',
  
  // Science & Innovation
  'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
  'https://www.sciencedaily.com/rss/top.xml'
];

const NEWSAPI_TOPIC_QUERIES = [
  'technology OR artificial intelligence OR software',
  'finance OR markets OR economy OR business',
  'politics OR election OR government OR policy',
  'climate OR environment OR energy',
  'security OR geopolitics OR defense'
];

export class NewsFetcher {
  constructor() {
    this.newsApiKey = process.env.NEWSAPI_KEY;
    this.guardianApiKey = process.env.GUARDIAN_API_KEY;
    this.newsDataApiKey = process.env.NEWSDATA_API_KEY;
    this.rssFeeds = (process.env.RSS_FEEDS || DEFAULT_RSS_FEEDS.join(','))
      .split(',')
      .map(feed => feed.trim())
      .filter(Boolean);
    this.maxArticlesPerRun = parseInt(process.env.MAX_ARTICLES_PER_RUN || '60'); // Increased to accommodate more diverse sources
    this.rssParser = new Parser({
      timeout: 10000,
      requestOptions: {
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36',
          'Accept': 'application/rss+xml, application/xml;q=0.9, */*;q=0.8'
        }
      }
    });
  }

  /**
   * Fetch news from NewsAPI.org
   */
  async fetchFromNewsAPI(query, pageSize = 6) {
    if (!this.newsApiKey) {
      logger.warn('NewsAPI key not configured, skipping NewsAPI fetch');
      return [];
    }

    try {
      const url = 'https://newsapi.org/v2/everything';
      const params = {
        q: query,
        pageSize,
        sortBy: 'publishedAt',
        language: 'en',
        apiKey: this.newsApiKey
      };

      const response = await axios.get(url, { params });
      const articles = response.data.articles || [];

      return articles.map(article => ({
        title: article.title,
        description: article.description,
        content: article.content || article.description,
        url: article.url,
        source: `NewsAPI:${article.source.name}`,
        author: article.author,
        published_at: article.publishedAt,
        image_url: article.urlToImage,
        category: this.inferCategory(article.title, article.description)
      }));
    } catch (error) {
      logger.error('NewsAPI fetch error:', error.message);
      return [];
    }
  }

  /**
   * Fetch news from The Guardian
   */
  async fetchFromGuardian(sections, pageSize = 6) {
    if (!this.guardianApiKey) {
      logger.warn('Guardian API key not configured, skipping Guardian fetch');
      return [];
    }

    try {
      const url = 'https://content.guardianapis.com/search';
      const params = {
        section: sections,
        'page-size': pageSize,
        'show-fields': 'headline,trailText,bodyText,thumbnail',
        'order-by': 'newest',
        'api-key': this.guardianApiKey
      };

      const response = await axios.get(url, { params });
      const results = response.data.response.results || [];

      return results.map(article => ({
        title: article.fields?.headline || article.webTitle,
        description: article.fields?.trailText,
        content: article.fields?.bodyText || article.fields?.trailText,
        url: article.webUrl,
        source: 'The Guardian',
        author: null,
        published_at: article.webPublicationDate,
        image_url: article.fields?.thumbnail,
        category: article.sectionName
      }));
    } catch (error) {
      logger.error('Guardian API fetch error:', error.message);
      return [];
    }
  }

  /**
   * Fetch curated RSS feeds
   */
  async fetchFromRSS(feedUrls = this.rssFeeds, limit = 6) {
    if (!feedUrls || feedUrls.length === 0) {
      logger.warn('No RSS feeds configured, skipping RSS fetch');
      return [];
    }

    const rssArticles = [];

    for (const feedUrl of feedUrls) {
      try {
        const trimmedUrl = feedUrl.trim();
        const feed = await this.rssParser.parseURL(trimmedUrl);
        const feedArticles = feed.items
          .slice(0, limit)
          .map(item => ({
            title: item.title,
            description: item.contentSnippet || item.content || item.summary,
            content: item.content || item['content:encoded'] || item.summary || item.contentSnippet,
            url: item.link,
            source: `RSS:${feed.title || new URL(trimmedUrl).hostname}`,
            author: item.creator || item.author,
            published_at: item.pubDate || item.isoDate || new Date().toISOString(),
            image_url: item.enclosure?.url,
            category: this.inferCategory(item.title, item.contentSnippet || item.summary)
          }));

        rssArticles.push(...feedArticles);
      } catch (error) {
        logger.warn(`RSS feed fetch error (${feedUrl}): ${error.message}`);
      }
    }

    logger.info(`Fetched ${rssArticles.length} articles from ${feedUrls.length} RSS feeds`);
    return rssArticles;
  }

  /**
   * Fetch from NewsData.io (optional API)
   */
  async fetchFromNewsData(categories = ['top', 'business', 'technology'], limit = 10) {
    if (!this.newsDataApiKey) {
      logger.info('NewsData API key not configured, skipping NewsData fetch');
      return [];
    }

    try {
      const url = 'https://newsdata.io/api/1/news';
      const params = {
        apikey: this.newsDataApiKey,
        category: categories.join(','),
        language: 'en',
        country: 'us',
        size: limit
      };

      const response = await axios.get(url, { params });
      const stories = response.data?.results || [];

      return stories.map(article => ({
        title: article.title,
        description: article.description,
        content: article.content,
        url: article.link,
        source: `NewsData:${article.source_id}`,
        author: article.creator?.[0] || null,
        published_at: article.pubDate,
        image_url: article.image_url,
        category: this.inferCategory(article.title, article.description || article.content)
      }));
    } catch (error) {
      logger.error('NewsData fetch error:', error.message);
      return [];
    }
  }

  /**
   * Infer category from title and description
   */
  inferCategory(title, description) {
    const text = `${title} ${description}`.toLowerCase();

    // Technology & Innovation (expanded)
    if (text.match(/tech|ai|artificial intelligence|software|startup|apple|google|microsoft|amazon|meta|facebook|twitter|tesla|spacex|robot|machine learning|blockchain|crypto|bitcoin|ethereum|web3|app|smartphone|iphone|android|gadget|innovation|silicon valley|cyber|hack|data|cloud|saas|programming|developer/i)) {
      return 'technology';
    }
    
    // Finance & Business
    if (text.match(/stock|market|economy|finance|trade|business|invest|bank|fed|inflation|gdp|wall street|nasdaq|dow|s&p|startup funding|venture capital|ipo/i)) {
      return 'finance';
    }
    
    // Politics & Government
    if (text.match(/politic|election|government|congress|senate|president|democrat|republican|vote|legislation|policy|diplomatic|minister|parliament/i)) {
      return 'politics';
    }
    
    // Health & Medical
    if (text.match(/health|medical|disease|vaccine|covid|pandemic|hospital|doctor|drug|pharmaceutical|fda|clinical/i)) {
      return 'health';
    }
    
    // Sports
    if (text.match(/sport|football|basketball|soccer|tennis|baseball|nfl|nba|world cup|olympic|athlete/i)) {
      return 'sports';
    }
    
    // Science
    if (text.match(/science|research|study|discovery|space|nasa|climate|environment|energy|solar|renewable|physicist|chemistry|biology/i)) {
      return 'science';
    }

    return 'general';
  }

  /**
   * Deduplicate articles by URL
   */
  deduplicateByURL(articles) {
    const seen = new Set();
    return articles.filter(article => {
      if (seen.has(article.url)) {
        return false;
      }
      seen.add(article.url);
      return true;
    });
  }

  /**
   * Store articles in Supabase (upsert to avoid duplicates)
   */
  async storeArticles(articles) {
    if (articles.length === 0) {
      logger.info('No articles to store');
      return [];
    }

    try {
      const { data, error } = await supabase
        .from('articles')
        .upsert(articles, { onConflict: 'url', ignoreDuplicates: true })
        .select();

      if (error) throw error;

      logger.info(`Stored ${data?.length || 0} new articles`);
      return data || [];
    } catch (error) {
      logger.error('Error storing articles:', error.message);
      throw error;
    }
  }

  /**
   * Main aggregation method - fetches from all sources
   */
  async aggregateNews() {
    logger.info('Starting news aggregation...');

    try {
      const fetchJobs = [
        ...NEWSAPI_TOPIC_QUERIES.map(query => this.fetchFromNewsAPI(query, 5)),
        this.fetchFromGuardian('world|business|technology|environment', 6),
        this.fetchFromRSS(this.rssFeeds, 4), // Fetch fewer per feed since we have more feeds
        this.fetchFromNewsData()
      ];

      const settledResults = await Promise.allSettled(fetchJobs);
      const allArticles = [];

      settledResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          allArticles.push(...result.value);
        } else {
          logger.warn(`Source fetch #${index + 1} failed: ${result.reason?.message || result.reason}`);
        }
      });

      logger.info(`Fetched ${allArticles.length} total articles from all sources`);

      // Deduplicate by URL
      const uniqueArticles = this.deduplicateByURL(allArticles);
      logger.info(`After deduplication: ${uniqueArticles.length} unique articles`);

      // Limit to max articles per run
      const limitedArticles = uniqueArticles.slice(0, this.maxArticlesPerRun);
      logger.info(`Limited to ${limitedArticles.length} articles for this run`);

      // Store in Supabase
      const storedArticles = await this.storeArticles(limitedArticles);

      logger.info('News aggregation complete');
      return storedArticles;
    } catch (error) {
      logger.error('News aggregation failed:', error);
      throw error;
    }
  }
}
