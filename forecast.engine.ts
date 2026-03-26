import { Injectable, Logger } from '@nestjs/common';

export interface TimeSeriesPoint {
  date: string;
  value: number;
}

export interface ForecastInput {
  historical: TimeSeriesPoint[];
  horizonDays: number;
  model?: 'arima' | 'linear' | 'moving_average' | 'hybrid';
}

export interface ForecastResult {
  predictions: TimeSeriesPoint[];
  scenarios: {
    pessimistic: TimeSeriesPoint[];
    realistic: TimeSeriesPoint[];
    optimistic: TimeSeriesPoint[];
  };
  summary: {
    forecast30d: number;
    forecast60d: number;
    forecast90d: number;
    forecast180d: number;
    projectedGrowth: number;
    confidence: number;
    trend: 'GROWING' | 'STABLE' | 'DECLINING';
  };
}

/**
 * ForecastEngine
 *
 * Implements three forecasting models:
 * 1. Linear Regression (baseline trend)
 * 2. Exponential Moving Average (short-term momentum)
 * 3. Simplified ARIMA (captures seasonality)
 *
 * The hybrid model combines all three with weighted averaging.
 */
@Injectable()
export class ForecastEngine {
  private readonly logger = new Logger(ForecastEngine.name);

  forecast(input: ForecastInput): ForecastResult {
    const { historical, horizonDays, model = 'hybrid' } = input;

    if (historical.length < 7) {
      return this.insufficientDataForecast(horizonDays);
    }

    const values = historical.map(p => p.value);

    let predictions: number[];

    switch (model) {
      case 'linear':
        predictions = this.linearRegression(values, horizonDays);
        break;
      case 'moving_average':
        predictions = this.exponentialMovingAverage(values, horizonDays);
        break;
      case 'arima':
        predictions = this.arimaSimplified(values, horizonDays);
        break;
      case 'hybrid':
      default:
        predictions = this.hybridForecast(values, horizonDays);
    }

    // Generate future dates
    const lastDate = new Date(historical[historical.length - 1].date);
    const futureDates = Array.from({ length: horizonDays }, (_, i) => {
      const d = new Date(lastDate);
      d.setDate(d.getDate() + i + 1);
      return d.toISOString().split('T')[0];
    });

    const realisticPredictions = futureDates.map((date, i) => ({
      date,
      value: Math.max(0, this.round(predictions[i] ?? predictions[predictions.length - 1])),
    }));

    // Variance factor based on data volatility
    const variance = this.calculateVolatility(values);
    const pessimisticFactor = 1 - variance * 0.5;
    const optimisticFactor = 1 + variance * 0.7;

    return {
      predictions: realisticPredictions,
      scenarios: {
        pessimistic: realisticPredictions.map(p => ({
          ...p,
          value: this.round(p.value * pessimisticFactor),
        })),
        realistic: realisticPredictions,
        optimistic: realisticPredictions.map(p => ({
          ...p,
          value: this.round(p.value * optimisticFactor),
        })),
      },
      summary: this.generateSummary(values, realisticPredictions, variance),
    };
  }

  // ── LINEAR REGRESSION ──────────────────────

  private linearRegression(values: number[], horizon: number): number[] {
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = values;

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((s, xi, i) => s + xi * y[i], 0);
    const sumX2 = x.reduce((s, xi) => s + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return Array.from({ length: horizon }, (_, i) =>
      intercept + slope * (n + i)
    );
  }

  // ── EXPONENTIAL MOVING AVERAGE ─────────────

  private exponentialMovingAverage(values: number[], horizon: number, alpha = 0.3): number[] {
    // Calculate EMA on historical data
    let ema = values[0];
    for (let i = 1; i < values.length; i++) {
      ema = alpha * values[i] + (1 - alpha) * ema;
    }

    // Detect recent trend from last 14 days
    const recentSlice = values.slice(-14);
    const recentTrend = recentSlice.length > 1
      ? (recentSlice[recentSlice.length - 1] - recentSlice[0]) / recentSlice.length
      : 0;

    return Array.from({ length: horizon }, (_, i) =>
      ema + recentTrend * (i + 1)
    );
  }

  // ── SIMPLIFIED ARIMA (AR + MA components) ──

  private arimaSimplified(values: number[], horizon: number): number[] {
    const p = 3; // AR order
    const q = 2; // MA order

    // Calculate AR coefficients via autocorrelation
    const arCoeffs = this.calculateARCoefficients(values, p);

    // Calculate residuals for MA
    const predictions: number[] = [];
    const errors: number[] = [];

    // Use last p values as seed
    const seed = values.slice(-p);

    for (let i = 0; i < horizon; i++) {
      const recentValues = i === 0
        ? seed
        : [...seed.slice(i), ...predictions].slice(-p);

      // AR component
      let arComponent = 0;
      for (let j = 0; j < p; j++) {
        arComponent += arCoeffs[j] * (recentValues[p - 1 - j] ?? seed[0]);
      }

      // MA component (dampen errors)
      let maComponent = 0;
      const recentErrors = errors.slice(-q);
      for (let j = 0; j < recentErrors.length; j++) {
        maComponent += 0.3 * recentErrors[j]; // MA coefficient = 0.3
      }

      const predicted = arComponent + maComponent;
      predictions.push(predicted);

      // Error against trend
      const trendValue = values[values.length - 1] + (i + 1) * this.calculateSlope(values);
      errors.push(trendValue - predicted);
    }

    return predictions;
  }

  // ── HYBRID MODEL ───────────────────────────

  private hybridForecast(values: number[], horizon: number): number[] {
    const linear = this.linearRegression(values, horizon);
    const ema = this.exponentialMovingAverage(values, horizon);
    const arima = this.arimaSimplified(values, horizon);

    // Adaptive weights based on recent fit
    const recentVariance = this.calculateVolatility(values.slice(-30));

    // High volatility → trust EMA more; low volatility → trust linear more
    const linearWeight = recentVariance < 0.2 ? 0.4 : 0.2;
    const emaWeight = recentVariance > 0.3 ? 0.5 : 0.3;
    const arimaWeight = 1 - linearWeight - emaWeight;

    return linear.map((_, i) =>
      linear[i] * linearWeight +
      ema[i] * emaWeight +
      arima[i] * arimaWeight
    );
  }

  // ── HELPERS ────────────────────────────────

  private calculateARCoefficients(values: number[], p: number): number[] {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const centered = values.map(v => v - mean);

    const coeffs: number[] = [];
    for (let lag = 1; lag <= p; lag++) {
      let num = 0, den = 0;
      for (let i = lag; i < centered.length; i++) {
        num += centered[i] * centered[i - lag];
        den += centered[i - lag] * centered[i - lag];
      }
      coeffs.push(den !== 0 ? num / den : 0.5);
    }

    return coeffs;
  }

  private calculateSlope(values: number[]): number {
    const n = values.length;
    if (n < 2) return 0;
    return (values[n - 1] - values[0]) / (n - 1);
  }

  private calculateVolatility(values: number[]): number {
    if (values.length < 2) return 0.2;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    if (mean === 0) return 0.2;
    const variance = values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / values.length;
    return Math.min(1, Math.sqrt(variance) / mean);
  }

  private generateSummary(
    historical: number[],
    forecasted: TimeSeriesPoint[],
    volatility: number,
  ) {
    const sum = (arr: TimeSeriesPoint[], days: number) =>
      arr.slice(0, days).reduce((s, p) => s + p.value, 0);

    const lastMonthAvg = historical.slice(-30).reduce((a, b) => a + b, 0) /
      Math.min(30, historical.length);

    const forecast30d = sum(forecasted, 30);
    const forecast60d = sum(forecasted, 60);
    const forecast90d = sum(forecasted, 90);
    const forecast180d = sum(forecasted, 180);

    const projectedGrowth = lastMonthAvg > 0
      ? ((forecast30d / 30 - lastMonthAvg) / lastMonthAvg) * 100
      : 0;

    const trend: 'GROWING' | 'STABLE' | 'DECLINING' =
      projectedGrowth > 5 ? 'GROWING' :
      projectedGrowth < -5 ? 'DECLINING' : 'STABLE';

    const confidence = Math.round(Math.max(30, Math.min(95, 85 - volatility * 50)));

    return {
      forecast30d: this.round(forecast30d),
      forecast60d: this.round(forecast60d),
      forecast90d: this.round(forecast90d),
      forecast180d: this.round(forecast180d),
      projectedGrowth: this.round(projectedGrowth),
      confidence,
      trend,
    };
  }

  private insufficientDataForecast(horizonDays: number): ForecastResult {
    const today = new Date();
    const pts = Array.from({ length: horizonDays }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() + i + 1);
      return { date: d.toISOString().split('T')[0], value: 0 };
    });

    return {
      predictions: pts,
      scenarios: { pessimistic: pts, realistic: pts, optimistic: pts },
      summary: {
        forecast30d: 0, forecast60d: 0, forecast90d: 0, forecast180d: 0,
        projectedGrowth: 0, confidence: 0, trend: 'STABLE',
      },
    };
  }

  private round(v: number, d = 2) {
    return Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
  }
}
