import { Injectable, Logger } from '@nestjs/common';

export interface ProductScoringInput {
  productName: string;
  category: string;
  supplierPrice: number;
  sellingPrice: number;
  netMargin: number;
  reviewCount?: number;
  averageRating?: number;
  trendSignals?: TrendSignal[];
}

export interface TrendSignal {
  platform: string;
  score: number;
  growth7d: number;
  growth30d: number;
}

export interface ProductScores {
  viralScore: number;       // 0-100
  trendMomentum: number;    // 0-100
  saturationRisk: number;   // 0-100
  profitPotential: number;  // 0-100
  scoreBreakdown: {
    trendScore: number;
    marginScore: number;
    demandScore: number;
    competitionScore: number;
    momentumScore: number;
  };
  recommendation: 'SCALE' | 'TEST' | 'MONITOR' | 'AVOID';
  reasoning: string[];
}

/**
 * ProductScoringService
 *
 * Multi-signal AI scoring engine that combines:
 * - Trend signals from multiple platforms
 * - Financial metrics (margin, ROI)
 * - Market demand indicators
 * - Competition analysis
 *
 * Returns composite scores used throughout the platform.
 */
@Injectable()
export class ProductScoringService {
  private readonly logger = new Logger(ProductScoringService.name);

  score(input: ProductScoringInput): ProductScores {
    const {
      netMargin,
      reviewCount = 0,
      averageRating = 0,
      trendSignals = [],
    } = input;

    // ── TREND SCORE (0-100) ──────────────────
    const trendScore = this.calculateTrendScore(trendSignals);

    // ── MARGIN SCORE (0-100) ─────────────────
    const marginScore = this.calculateMarginScore(netMargin);

    // ── DEMAND SCORE (0-100) ─────────────────
    const demandScore = this.calculateDemandScore(reviewCount, averageRating);

    // ── COMPETITION SCORE (0-100, higher = less competition) ─────
    const competitionScore = this.calculateCompetitionScore(reviewCount, trendSignals);

    // ── MOMENTUM SCORE (0-100) ───────────────
    const momentumScore = this.calculateMomentumScore(trendSignals);

    // ── COMPOSITE VIRAL SCORE ────────────────
    // Weighted formula optimized for e-commerce success prediction
    const viralScore = Math.min(100, Math.round(
      trendScore * 0.30 +
      marginScore * 0.25 +
      demandScore * 0.20 +
      competitionScore * 0.15 +
      momentumScore * 0.10
    ));

    // ── SATURATION RISK (inverse of competition score) ──────
    const saturationRisk = Math.round(
      (100 - competitionScore) * 0.6 +
      (reviewCount > 10000 ? 40 : reviewCount / 250)
    );

    // ── PROFIT POTENTIAL ─────────────────────
    const profitPotential = Math.round(
      marginScore * 0.50 +
      demandScore * 0.30 +
      trendScore * 0.20
    );

    // ── RECOMMENDATION ───────────────────────
    const { recommendation, reasoning } = this.generateRecommendation({
      viralScore,
      marginScore,
      saturationRisk,
      profitPotential,
      netMargin,
    });

    return {
      viralScore,
      trendMomentum: momentumScore,
      saturationRisk: Math.min(100, saturationRisk),
      profitPotential,
      scoreBreakdown: {
        trendScore,
        marginScore,
        demandScore,
        competitionScore,
        momentumScore,
      },
      recommendation,
      reasoning,
    };
  }

  private calculateTrendScore(signals: TrendSignal[]): number {
    if (signals.length === 0) return 30; // Neutral default

    // Platform weights
    const platformWeights: Record<string, number> = {
      TIKTOK_SHOP: 1.5,
      GOOGLE_TRENDS: 1.2,
      AMAZON: 1.3,
      SHOPEE: 1.1,
      META_ADS: 1.0,
      ALIEXPRESS: 0.9,
    };

    let totalWeight = 0;
    let weightedScore = 0;

    for (const signal of signals) {
      const weight = platformWeights[signal.platform] ?? 1.0;
      weightedScore += signal.score * weight;
      totalWeight += weight;
    }

    return totalWeight > 0
      ? Math.min(100, Math.round(weightedScore / totalWeight))
      : 30;
  }

  private calculateMarginScore(netMargin: number): number {
    // Scale: <0% = 0, 0-10% = 0-30, 10-20% = 30-60, 20-35% = 60-85, >35% = 85-100
    if (netMargin <= 0) return 0;
    if (netMargin <= 10) return Math.round((netMargin / 10) * 30);
    if (netMargin <= 20) return Math.round(30 + ((netMargin - 10) / 10) * 30);
    if (netMargin <= 35) return Math.round(60 + ((netMargin - 20) / 15) * 25);
    return Math.min(100, Math.round(85 + ((netMargin - 35) / 15) * 15));
  }

  private calculateDemandScore(reviewCount: number, avgRating: number): number {
    const ratingFactor = avgRating > 0 ? (avgRating / 5) * 40 : 20;
    const reviewFactor = Math.min(60, Math.log10(reviewCount + 1) * 20);
    return Math.round(ratingFactor + reviewFactor);
  }

  private calculateCompetitionScore(reviewCount: number, signals: TrendSignal[]): number {
    // More reviews = more competition = lower score
    const competitionFromReviews = Math.max(0, 100 - Math.log10(reviewCount + 1) * 20);

    // Growing trends in early stage = less competition
    const avgGrowth = signals.length > 0
      ? signals.reduce((sum, s) => sum + s.growth7d, 0) / signals.length
      : 0;

    const newnessBonuis = avgGrowth > 50 ? 20 : avgGrowth > 20 ? 10 : 0;

    return Math.min(100, Math.round(competitionFromReviews * 0.8 + newnessBonuis));
  }

  private calculateMomentumScore(signals: TrendSignal[]): number {
    if (signals.length === 0) return 20;

    const avgGrowth7d = signals.reduce((sum, s) => sum + (s.growth7d || 0), 0) / signals.length;
    const avgGrowth30d = signals.reduce((sum, s) => sum + (s.growth30d || 0), 0) / signals.length;

    // Recent growth weighted more (7d × 0.6 + 30d × 0.4)
    const rawMomentum = avgGrowth7d * 0.6 + avgGrowth30d * 0.4;

    // Normalize: 0% growth = 20, 100% growth = 100
    return Math.min(100, Math.round(20 + (rawMomentum / 100) * 80));
  }

  private generateRecommendation(params: {
    viralScore: number;
    marginScore: number;
    saturationRisk: number;
    profitPotential: number;
    netMargin: number;
  }) {
    const { viralScore, marginScore, saturationRisk, netMargin } = params;
    const reasoning: string[] = [];

    let recommendation: ProductScores['recommendation'];

    if (viralScore >= 75 && marginScore >= 60 && saturationRisk <= 50) {
      recommendation = 'SCALE';
      reasoning.push('Alto viral score com margem sólida — forte candidato para escala');
      reasoning.push(`Margem líquida de ${netMargin.toFixed(1)}% está acima do ideal mínimo de 20%`);
      reasoning.push('Risco de saturação controlado — janela de oportunidade aberta');
    } else if (viralScore >= 55 && marginScore >= 40) {
      recommendation = 'TEST';
      reasoning.push('Produto com potencial — teste com estoque reduzido antes de escalar');
      if (saturationRisk > 60) reasoning.push('Atenção: mercado com sinais de saturação crescente');
    } else if (viralScore >= 35) {
      recommendation = 'MONITOR';
      reasoning.push('Tendência em desenvolvimento — acompanhe por 2-4 semanas');
      if (marginScore < 40) reasoning.push('Margem abaixo do ideal — revise precificação ou fornecedor');
    } else {
      recommendation = 'AVOID';
      reasoning.push('Baixo potencial viral e de lucro no momento atual');
      if (netMargin < 0) reasoning.push('Produto com margem negativa — inviável sem ajuste de preço');
    }

    return { recommendation, reasoning };
  }
}
