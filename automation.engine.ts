import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';

/**
 * AutomationEngine
 *
 * Runs scheduled jobs that power the platform's intelligent automations:
 *
 * 1. Daily product suggestions (06:00 BRT)
 * 2. Margin drop alerts (every 4h)
 * 3. Viral product detection (every 2h)
 * 4. Weekly report generation (Monday 08:00 BRT)
 * 5. Stock scale suggestions (daily 07:00)
 */
@Injectable()
export class AutomationEngine {
  private readonly logger = new Logger(AutomationEngine.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('notifications') private readonly notifQueue: Queue,
    @InjectQueue('ai-scoring') private readonly aiQueue: Queue,
  ) {}

  // ── 1. DAILY AI PRODUCT SUGGESTIONS ───────────────────────────────────────

  @Cron('0 9 * * *', { timeZone: 'America/Sao_Paulo' })
  async dailyProductSuggestions() {
    this.logger.log('🤖 Running daily product suggestions...');

    const organizations = await this.prisma.organization.findMany({
      where: { subscriptionStatus: { in: ['ACTIVE', 'TRIALING'] } },
      select: { id: true, name: true },
    });

    for (const org of organizations) {
      // Find high-trend signals not yet in user's catalog
      const trendSignals = await this.prisma.trendSignal.findMany({
        where: { score: { gte: 70 } },
        orderBy: { score: 'desc' },
        take: 20,
      });

      const existingKeywords = await this.prisma.product.findMany({
        where: { organizationId: org.id },
        select: { tags: true, name: true },
      });

      const existingKeywordSet = new Set(
        existingKeywords.flatMap(p => [...p.tags, ...p.name.toLowerCase().split(' ')])
      );

      const newOpportunities = trendSignals.filter(signal =>
        !existingKeywordSet.has(signal.keyword.toLowerCase())
      ).slice(0, 5);

      if (newOpportunities.length > 0) {
        await this.notifQueue.add('create-notification', {
          organizationId: org.id,
          title: `💡 ${newOpportunities.length} nova(s) oportunidade(s) detectada(s) hoje`,
          message: `A IA detectou tendências com alto potencial não exploradas no seu catálogo: ${newOpportunities.map(o => o.keyword).join(', ')}. Acesse Busca de Produtos para importar.`,
          type: 'TREND_ALERT',
          priority: 'NORMAL',
        });
      }
    }

    this.logger.log(`✓ Daily suggestions processed for ${organizations.length} orgs`);
  }

  // ── 2. MARGIN DROP ALERTS ──────────────────────────────────────────────────

  @Cron('0 */4 * * *') // Every 4 hours
  async checkMarginDrops() {
    this.logger.log('📉 Checking margin drops...');

    const products = await this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        netMargin: { lt: 20 },
        organization: { subscriptionStatus: { in: ['ACTIVE', 'TRIALING'] } },
      },
      include: { organization: true },
      take: 200,
    });

    // Group by organization
    const byOrg = new Map<string, typeof products>();
    for (const p of products) {
      const existing = byOrg.get(p.organizationId) ?? [];
      existing.push(p);
      byOrg.set(p.organizationId, existing);
    }

    for (const [orgId, orgProducts] of byOrg) {
      // Check if we already sent this alert today
      const recentAlert = await this.prisma.notification.findFirst({
        where: {
          organizationId: orgId,
          type: 'MARGIN_ALERT',
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });

      if (recentAlert) continue; // Don't spam

      const critical = orgProducts.filter(p => (p.netMargin ?? 0) < 10);
      const warning = orgProducts.filter(p => (p.netMargin ?? 0) >= 10 && (p.netMargin ?? 0) < 20);

      let message = '';
      let priority: 'HIGH' | 'CRITICAL' | 'NORMAL' = 'NORMAL';

      if (critical.length > 0) {
        message = `🚨 ${critical.length} produto(s) com margem negativa ou abaixo de 10%: ${critical.map(p => p.name).slice(0, 3).join(', ')}`;
        priority = 'CRITICAL';
      } else {
        message = `⚠️ ${warning.length} produto(s) com margem abaixo de 20%: ${warning.map(p => p.name).slice(0, 3).join(', ')}. Revise precificação.`;
        priority = 'HIGH';
      }

      await this.notifQueue.add('create-notification', {
        organizationId: orgId,
        title: 'Alerta de margem detectado',
        message,
        type: 'MARGIN_ALERT',
        priority,
      });
    }

    this.logger.log(`✓ Margin check done. ${products.length} products flagged.`);
  }

  // ── 3. VIRAL PRODUCT DETECTION ─────────────────────────────────────────────

  @Cron('0 */2 * * *') // Every 2 hours
  async detectViralProducts() {
    this.logger.log('🔥 Detecting viral products...');

    // Find products that recently crossed the viral threshold (score >= 80)
    // In production: compare with previous score snapshot
    const newlyViral = await this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        viralScore: { gte: 80 },
        organization: { subscriptionStatus: { in: ['ACTIVE', 'TRIALING'] } },
      },
      include: { organization: true },
      orderBy: { viralScore: 'desc' },
      take: 50,
    });

    for (const product of newlyViral) {
      // Check if alert already sent in last 24h for this product
      const existing = await this.prisma.notification.findFirst({
        where: {
          organizationId: product.organizationId,
          type: 'VIRAL_ALERT',
          data: { path: ['productId'], equals: product.id },
          createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });

      if (existing) continue;

      await this.notifQueue.add('create-notification', {
        organizationId: product.organizationId,
        title: `🔥 ${product.name} está viral!`,
        message: `Viral Score: ${product.viralScore}/100. Tendência acelerada detectada. Margem: ${product.netMargin?.toFixed(1)}%. Considere aumentar estoque e investir em anúncios agora.`,
        type: 'VIRAL_ALERT',
        priority: 'HIGH',
        data: { productId: product.id, viralScore: product.viralScore },
      });
    }

    this.logger.log(`✓ Viral detection done. ${newlyViral.length} viral products found.`);
  }

  // ── 4. WEEKLY REPORT ───────────────────────────────────────────────────────

  @Cron('0 8 * * 1', { timeZone: 'America/Sao_Paulo' }) // Mondays 08:00 BRT
  async weeklyReport() {
    this.logger.log('📊 Generating weekly reports...');

    const organizations = await this.prisma.organization.findMany({
      where: { subscriptionStatus: { in: ['ACTIVE', 'TRIALING'] } },
    });

    for (const org of organizations) {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const [sales, topProduct] = await Promise.all([
        this.prisma.salesRecord.aggregate({
          where: { organizationId: org.id, date: { gte: weekAgo } },
          _sum: { revenue: true, profit: true, quantity: true },
          _count: true,
        }),
        this.prisma.product.findFirst({
          where: { organizationId: org.id },
          orderBy: { viralScore: 'desc' },
        }),
      ]);

      const revenue = sales._sum.revenue ?? 0;
      const profit = sales._sum.profit ?? 0;
      const margin = revenue > 0 ? ((profit / revenue) * 100).toFixed(1) : '0';

      await this.notifQueue.add('create-notification', {
        organizationId: org.id,
        title: '📊 Relatório semanal disponível',
        message: `Semana encerrada: Faturamento R$ ${revenue.toLocaleString('pt-BR')} · Lucro R$ ${profit.toLocaleString('pt-BR')} · Margem ${margin}% · ${sales._sum.quantity ?? 0} unidades vendidas${topProduct ? ` · Destaque: ${topProduct.name}` : ''}.`,
        type: 'WEEKLY_REPORT',
        priority: 'LOW',
        data: { revenue, profit, units: sales._sum.quantity },
      });
    }

    this.logger.log(`✓ Weekly reports queued for ${organizations.length} orgs`);
  }

  // ── 5. STOCK SCALE SUGGESTIONS ─────────────────────────────────────────────

  @Cron('0 7 * * *', { timeZone: 'America/Sao_Paulo' }) // Daily 07:00
  async stockScaleSuggestions() {
    this.logger.log('📦 Analyzing stock scale opportunities...');

    // Find high-viral products with good margins → suggest stocking up
    const opportunities = await this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        viralScore: { gte: 75 },
        netMargin: { gte: 25 },
        organization: { subscriptionStatus: { in: ['ACTIVE', 'TRIALING'] } },
      },
      include: {
        salesHistory: {
          where: { date: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        },
      },
      take: 100,
    });

    const orgAlerts = new Map<string, string[]>();

    for (const product of opportunities) {
      const weeklyUnits = product.salesHistory.reduce((s, r) => s + r.quantity, 0);
      if (weeklyUnits < 5) continue; // Not selling enough to suggest scaling

      const existing = orgAlerts.get(product.organizationId) ?? [];
      existing.push(`${product.name} (${weeklyUnits} un/semana)`);
      orgAlerts.set(product.organizationId, existing);
    }

    for (const [orgId, productList] of orgAlerts) {
      if (productList.length === 0) continue;

      await this.notifQueue.add('create-notification', {
        organizationId: orgId,
        title: `📦 ${productList.length} produto(s) com potencial de escala`,
        message: `Estes produtos têm alta demanda e boa margem — considere aumentar estoque: ${productList.slice(0, 3).join('; ')}`,
        type: 'SYSTEM',
        priority: 'NORMAL',
      });
    }

    this.logger.log(`✓ Stock suggestions done for ${orgAlerts.size} orgs`);
  }

  // ── 6. RE-SCORE PRODUCTS (nightly) ─────────────────────────────────────────

  @Cron('0 3 * * *', { timeZone: 'America/Sao_Paulo' }) // 03:00 BRT nightly
  async rescoreAllProducts() {
    this.logger.log('🧠 Nightly AI re-scoring...');

    const products = await this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        organization: { subscriptionStatus: { in: ['ACTIVE', 'TRIALING'] } },
      },
      select: { id: true, organizationId: true, name: true, category: true },
      take: 1000,
    });

    // Queue in batches of 50 to avoid flooding
    const batches = this.chunk(products, 50);
    for (let i = 0; i < batches.length; i++) {
      await this.aiQueue.addBulk(
        batches[i].map(p => ({
          name: 'score-product',
          data: { productId: p.id, organizationId: p.organizationId, name: p.name, category: p.category },
          opts: { delay: i * 5000, attempts: 3 },
        }))
      );
    }

    this.logger.log(`✓ Re-scoring queued for ${products.length} products`);
  }

  private chunk<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
    return chunks;
  }
}
