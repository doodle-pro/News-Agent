# News & Trend Intelligence Agent

A comprehensive news intelligence platform that fetches, analyzes, and visualizes news articles from multiple sources, providing sentiment analysis, trend detection, and automated alerts.

## 🏗️ Architecture

- **Processing Pipeline** (Oracle Server): Node.js-based news fetching, OpenAI analysis, and trend detection
- **Backend** (Supabase): PostgreSQL database, real-time subscriptions, and API
- **Frontend** (Next.js): Interactive dashboard with charts and visualizations

## 📁 Project Structure

```
.
├── pipeline/                 # Oracle server processing pipeline
│   ├── src/
│   │   ├── fetchers/        # News source fetchers
│   │   ├── analyzers/       # OpenAI analysis modules
│   │   ├── detectors/       # Trend and alert detection
│   │   └── utils/           # Shared utilities
│   ├── package.json
│   └── .env.example
│
└── frontend/                 # Next.js dashboard
    ├── src/
    │   ├── app/             # Next.js app router pages
    │   ├── components/      # React components
    │   └── lib/             # Utilities and Supabase client
    ├── package.json
    └── .env.local.example
```

## 🚀 Quick Start

### Prerequisites

- Node.js 20 LTS
- npm (or yarn/pnpm)
- Supabase account (free tier works fine)
- API Keys:
  - NewsAPI (https://newsapi.org/)
  - The Guardian API (https://open-platform.theguardian.com/)
  - OpenAI API (https://platform.openai.com/)
  - NewsData API (optional - https://newsdata.io/)

### 1. Setup Supabase Database

1. Create a new Supabase project at https://supabase.com
2. Go to SQL Editor in your Supabase dashboard
3. Run the SQL schema from `pipeline/schema.sql` to create all necessary tables
4. Save your Supabase URL, Service Role Key, and Anon Key for later

### 2. Setup Processing Pipeline (Backend)

The pipeline runs on your server (Oracle or any Node.js-compatible server) and processes news articles.

```bash
# Navigate to pipeline directory
cd pipeline

# Install dependencies
npm install

# Create environment file from example
cp .env.example .env

# Edit .env file with your actual API keys
# Required keys:
#   - SUPABASE_URL and SUPABASE_SERVICE_KEY
#   - OPENAI_API_KEY (use gpt-4o-mini for cost efficiency)
#   - NEWSAPI_KEY and GUARDIAN_API_KEY
#   - Optional: NEWSDATA_API_KEY, RSS_FEEDS

# Run the pipeline
npm start
```

**Pipeline Commands:**
- `npm start` - Run the pipeline once or in scheduled mode
- `npm run dev` - Run with auto-reload (development mode)
- `node src/index.js` - Direct execution

**For Production (with PM2):**
```bash
# Install PM2 globally if not already installed
npm install -g pm2

# Start the pipeline as a daemon
pm2 start src/index.js --name news-pipeline

# Save PM2 configuration
pm2 save

# Setup PM2 to start on system boot
pm2 startup

# View logs
pm2 logs news-pipeline

# Monitor status
pm2 status
```

**Pipeline Configuration (.env):**
```bash
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key

# OpenAI Configuration
OPENAI_API_KEY=your-openai-key
OPENAI_MODEL=gpt-4o-mini  # Cost-efficient model

# News API Keys
NEWSAPI_KEY=your-newsapi-key
GUARDIAN_API_KEY=your-guardian-key
NEWSDATA_API_KEY=optional-newsdata-key  # Optional

# Processing Configuration
RSS_FEEDS=https://feeds.bbci.co.uk/news/world/rss.xml,https://rss.cnn.com/rss/edition_world.rss
MAX_ARTICLES_PER_RUN=40
BATCH_SIZE=10

# Categories for Newsletter
NEWSLETTER_CATEGORIES=Global Affairs,Business & Markets,Science & Innovation,Society & Culture,Environment & Climate

# Logging
LOG_LEVEL=info
```

### 3. Setup Frontend (Dashboard)

The frontend is a Next.js application that displays the analyzed news data.

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Create environment file from example
cp .env.local.example .env.local

# Edit .env.local with your Supabase credentials
# You need:
#   - NEXT_PUBLIC_SUPABASE_URL (same as pipeline)
#   - NEXT_PUBLIC_SUPABASE_ANON_KEY (from Supabase dashboard)

# Run development server
npm run dev
```

The frontend will be available at http://localhost:3000

**Frontend Commands:**
- `npm run dev` - Start development server (http://localhost:3000)
- `npm run build` - Create production build
- `npm start` - Run production server (after build)
- `npm run lint` - Run ESLint for code quality

**Frontend Configuration (.env.local):**
```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### 4. Running Both Services

For local development, you'll need two terminal windows:

**Terminal 1 - Pipeline:**
```bash
cd pipeline
npm run dev  # or npm start
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

Then open http://localhost:3000 in your browser to see the dashboard.

### 5. Verify Everything Works

1. **Check Pipeline**: The pipeline should log activity showing it's fetching and processing articles
2. **Check Database**: Go to Supabase dashboard → Table Editor → verify `articles` table is being populated
3. **Check Frontend**: Open http://localhost:3000 and you should see articles, trends, and analytics
4. **Check Real-time**: Articles should appear in the dashboard as they're processed

## 📊 Features

- ✅ Multi-source news aggregation (NewsAPI, Guardian, NewsData.io, curated RSS)
- ✅ AI-powered sentiment analysis
- ✅ Entity extraction (people, organizations, locations)
- ✅ Trend detection with scoring
- ✅ Real-time breaking news alerts
- ✅ Sentiment shift detection
- ✅ Interactive dashboards with charts
- ✅ 30-day historical data retention
- ✅ Real-time updates via Supabase

## 💰 Cost Estimation

- **OpenAI API**: ~$6/month (GPT-4o-mini, 200 articles/day)
- **Supabase**: Free tier (sufficient for MVP)
- **Vercel**: Free tier
- **Oracle Server**: Already available

**Total: ~$6/month**

## 📖 Documentation

See [NEWS_INTELLIGENCE_AGENT_PLAN.md](./NEWS_INTELLIGENCE_AGENT_PLAN.md) for detailed technical architecture and implementation plan.

## 🛠️ Development

### Pipeline Development

```bash
cd pipeline

# Development with auto-reload
npm run dev

# Standard run
npm start

# Direct execution
node src/index.js

# Run tests (when available)
npm run test

# Lint code
npm run lint
```

**Pipeline Structure:**
- `src/index.js` - Main entry point with cron scheduling
- `src/fetchers/NewsFetcher.js` - Fetches articles from multiple sources
- `src/analyzers/ArticleAnalyzer.js` - OpenAI-powered sentiment analysis
- `src/analyzers/CategorySummarizer.js` - Generates category summaries
- `src/detectors/TrendDetector.js` - Identifies trending topics
- `src/detectors/AlertSystem.js` - Creates breaking news alerts
- `src/utils/supabase.js` - Database client
- `src/utils/logger.js` - Logging utility

### Frontend Development

```bash
cd frontend

# Start development server (port 3000)
npm run dev

# Create production build
npm run build

# Run production server
npm start

# Lint code
npm run lint

# Type checking
npx tsc --noEmit
```

**Frontend Structure:**
- `app/` - Next.js 15 app router pages
  - `page.tsx` - Dashboard home
  - `articles/page.tsx` - Articles list
  - `trends/page.tsx` - Trends analysis
  - `alerts/page.tsx` - Breaking news alerts
  - `entities/page.tsx` - Entities tracking
  - `categories/[category]/page.tsx` - Category view
- `components/` - React components
  - `layout/Header.tsx` - Navigation header
  - `ui/` - Reusable UI components
- `lib/` - Utilities and clients
  - `supabase.ts` - Supabase client
  - `utils.ts` - Helper functions
- `types/index.ts` - TypeScript type definitions

## � Troubleshooting

### Pipeline Issues

**Error: "Cannot find module"**
```bash
cd pipeline
rm -rf node_modules package-lock.json
npm install
```

**Error: "Invalid API key"**
- Verify all API keys in `.env` are correct and active
- Check that there are no extra spaces or quotes in the .env file

**No articles being fetched:**
- Check API rate limits (NewsAPI free tier: 100 requests/day)
- Verify internet connection
- Check logs for specific errors: `pm2 logs news-pipeline`

**Database connection errors:**
- Verify `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in `.env`
- Check Supabase project is active and accessible
- Run the schema.sql to ensure all tables exist

### Frontend Issues

**Error: "Module not found" or build errors**
```bash
cd frontend
rm -rf .next node_modules package-lock.json
npm install
npm run dev
```

**No data showing in dashboard:**
- Verify pipeline is running and processing articles
- Check Supabase tables have data
- Verify `.env.local` has correct Supabase credentials
- Check browser console for errors

**Port 3000 already in use:**
```bash
# Use a different port
PORT=3001 npm run dev
```

**Real-time updates not working:**
- Verify Supabase Realtime is enabled in dashboard
- Check browser console for WebSocket errors
- Ensure `NEXT_PUBLIC_SUPABASE_ANON_KEY` is correct

### Common Issues

**"Rate limit exceeded" errors:**
- NewsAPI free tier: 100 requests/day
- Guardian API: 500 requests/day
- Reduce `MAX_ARTICLES_PER_RUN` in pipeline `.env`

**High OpenAI costs:**
- Ensure using `gpt-4o-mini` model (not gpt-4)
- Reduce `MAX_ARTICLES_PER_RUN` to process fewer articles
- Check OpenAI usage dashboard regularly

**PM2 process not starting:**
```bash
# Check PM2 logs
pm2 logs news-pipeline

# Restart process
pm2 restart news-pipeline

# Delete and recreate
pm2 delete news-pipeline
pm2 start src/index.js --name news-pipeline
pm2 save
```

## �📦 Deployment

### Frontend (Vercel)

1. **Push to GitHub:**
```bash
git add .
git commit -m "Ready for deployment"
git push origin main
```

2. **Deploy to Vercel:**
```bash
cd frontend

# Install Vercel CLI (if not already installed)
npm install -g vercel

# Deploy
vercel deploy

# For production
vercel --prod
```

Or connect your GitHub repository to Vercel dashboard for automatic deployments.

**Vercel Environment Variables:**
- Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel dashboard
- Settings → Environment Variables

### Pipeline (Oracle Server / VPS)

**Option 1: Direct Deployment**
```bash
# SSH into your server
ssh user@your-server

# Clone repository
git clone https://github.com/your-username/aws-hackathon.git
cd aws-hackathon/pipeline

# Install dependencies
npm install

# Configure environment
cp .env.example .env
nano .env  # Edit with your keys

# Start with PM2
npm install -g pm2
pm2 start src/index.js --name news-pipeline
pm2 save
pm2 startup
```

**Option 2: Using Docker**
```bash
# Create Dockerfile in pipeline directory
# Then build and run
docker build -t news-pipeline .
docker run -d --name news-pipeline --env-file .env news-pipeline
```

**Option 3: Using systemd**
```bash
# Create service file at /etc/systemd/system/news-pipeline.service
sudo systemctl enable news-pipeline
sudo systemctl start news-pipeline
sudo systemctl status news-pipeline
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment guides.

## 🔑 Environment Variables

### Pipeline (.env)

```
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_KEY=your-service-key
NEWSAPI_KEY=your-newsapi-key
GUARDIAN_API_KEY=your-guardian-key
OPENAI_API_KEY=your-openai-key
NEWSDATA_API_KEY=optional-newsdata-key
RSS_FEEDS=comma-separated custom RSS feeds (optional)
MAX_ARTICLES_PER_RUN=40
```

### Frontend (.env.local)

```
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## 📝 License

MIT
