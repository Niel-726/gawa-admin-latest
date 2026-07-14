require('express-async-errors');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const routes = require('./routes');
const { auditMiddleware } = require('./middleware/auditLogger');

const app = express();

// Rate limiting
const rateLimit = require('express-rate-limit');
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again later' },
});

// Security & parsing middleware
app.use(helmet({
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: false, // CSP managed by frontend
}));
app.use(cors({ origin: config.corsOrigins.split(','), credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Apply rate limiting: generous for general API, strict for auth
app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);

// Audit logging middleware for non-GET requests
app.use(auditMiddleware);

// API routes
app.use('/api', routes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[ERROR]', err.stack || err.message);
  res.status(err.status || 500).json({ error: 'Internal server error', message: config.nodeEnv === 'development' ? err.message : 'Something went wrong' });
});

// Auto-process expired completion reviews every 5 minutes
const supabase = require('./db/supabase');
const REVIEW_DAYS = 3;
async function autoProcessExpiredReviews() {
  try {
    const now = new Date().toISOString();
    const { data: expired } = await supabase
      .from('proposals')
      .select('*, jobs(*)')
      .eq('completion_status', 'completed')
      .is('client_response', null)
      .lt('review_deadline', now);

    if (!expired || expired.length === 0) return;

    for (const proposal of expired) {
      try {
        const job = proposal.jobs;
        const { error: txnErr } = await supabase
          .from('transactions')
          .insert({
            type: 'job_payment',
            amount: proposal.amount || job.budget || 0,
            status: 'completed',
            payment_method: 'wallet',
            user_id: proposal.talent_id,
            related_id: job.id,
            related_type: 'job',
            description: `Auto-payment for job "${job.title}" — client did not respond within ${REVIEW_DAYS}-day window`,
            net_amount: proposal.amount || job.budget || 0,
          });
        if (txnErr) { console.error('[Auto-complete] Payment error:', txnErr.message); continue; }

        await supabase.from('jobs').update({ status: 'finished', updated_at: now }).eq('id', job.id);
        await supabase.from('proposals').update({
          completion_status: 'verified',
          client_response: 'confirmed',
          client_responded_at: now,
        }).eq('id', proposal.id);

        console.log(`[Auto-complete] Job "${job.title}" auto-completed — payment released.`);
      } catch (err) {
        console.error(`[Auto-complete] Failed for proposal ${proposal.id}:`, err.message);
      }
    }
  } catch (err) {
    console.error('[Auto-complete] Error:', err.message);
  }
}

function scheduleAutoProcessExpiredReviews({ startupDelayMs = 30_000, intervalMs = 5 * 60 * 1000, onTick = autoProcessExpiredReviews } = {}) {
  if (process.env.DISABLE_AUTO_REVIEWS === 'true') {
    console.log('  Auto-complete: disabled by environment');
    return null;
  }

  setTimeout(() => {
    onTick();
    setInterval(() => {
      onTick();
    }, intervalMs);
  }, startupDelayMs);

  return { startupDelayMs, intervalMs };
}

function startServer(port = Number(config.port) || 4000, attempt = 0, maxAttempts = 10) {
  const candidatePort = port + attempt;
  const server = app.listen(candidatePort, () => {
    const actualPort = server.address().port;
    console.log(`\n  GAWA Admin API Server`);
    console.log(`  ${'='.repeat(30)}`);
    console.log(`  Environment: ${config.nodeEnv}`);
    console.log(`  Port:        ${actualPort}`);
    console.log(`  API Base:    http://localhost:${actualPort}/api`);
    console.log(`  ${'='.repeat(30)}\n`);

    scheduleAutoProcessExpiredReviews();
    console.log(`  Auto-complete: starting after a 30s warm-up and then running every 5 minutes`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      server.close(() => {});

      if (attempt < maxAttempts) {
        const nextPort = candidatePort + 1;
        console.warn(`Port ${candidatePort} is busy, trying ${nextPort} instead.`);
        return startServer(port, attempt + 1, maxAttempts);
      }

      console.error(`Unable to find a free port after ${maxAttempts + 1} attempts.`);
      process.exit(1);
    }

    throw error;
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer, scheduleAutoProcessExpiredReviews };
