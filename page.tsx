'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  TrendingUp, TrendingDown, DollarSign, Package,
  AlertTriangle, Zap, Star, ArrowRight, RefreshCw
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────

interface DashboardMetrics {
  revenue: {
    current: number;
    previous: number;
    growth: number;
    projected30d: number;
  };
  profit: {
    current: number;
    margin: number;
    growth: number;
  };
  products: {
    total: number;
    viral: number;
    atRisk: number;
  };
  alerts: Alert[];
  topProducts: TopProduct[];
  revenueChart: ChartPoint[];
  categoryBreakdown: CategoryPoint[];
}

interface Alert {
  id: string;
  type: 'viral' | 'margin' | 'trend' | 'competitor';
  title: string;
  message: string;
  priority: 'critical' | 'high' | 'normal';
  createdAt: string;
}

interface TopProduct {
  id: string;
  name: string;
  viralScore: number;
  revenue: number;
  margin: number;
  trend: 'up' | 'down' | 'stable';
  recommendation: 'SCALE' | 'TEST' | 'MONITOR' | 'AVOID';
}

interface ChartPoint {
  date: string;
  revenue: number;
  profit: number;
  projected?: number;
}

interface CategoryPoint {
  category: string;
  revenue: number;
  products: number;
}

// ─────────────────────────────────────────────
// COMPONENTS
// ─────────────────────────────────────────────

function MetricCard({
  title,
  value,
  change,
  icon: Icon,
  prefix = '',
  suffix = '',
  loading = false,
}: {
  title: string;
  value: number | string;
  change?: number;
  icon: React.ElementType;
  prefix?: string;
  suffix?: string;
  loading?: boolean;
}) {
  const isPositive = (change ?? 0) >= 0;

  return (
    <Card className="relative overflow-hidden">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">{title}</p>
            {loading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <p className="text-2xl font-semibold tracking-tight">
                {prefix}{typeof value === 'number' ? value.toLocaleString('pt-BR') : value}{suffix}
              </p>
            )}
          </div>
          <div className="rounded-lg bg-primary/10 p-2.5">
            <Icon className="h-5 w-5 text-primary" />
          </div>
        </div>

        {change !== undefined && !loading && (
          <div className={cn(
            'mt-3 flex items-center gap-1 text-sm',
            isPositive ? 'text-emerald-500' : 'text-red-500'
          )}>
            {isPositive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            <span>{isPositive ? '+' : ''}{change.toFixed(1)}% vs. mês anterior</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AlertCard({ alert }: { alert: Alert }) {
  const colors = {
    critical: 'border-red-500/50 bg-red-500/5',
    high: 'border-amber-500/50 bg-amber-500/5',
    normal: 'border-border bg-muted/30',
  };

  const icons = {
    viral: '🔥',
    margin: '⚠️',
    trend: '📈',
    competitor: '🕵️',
  };

  return (
    <div className={cn(
      'flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50',
      colors[alert.priority]
    )}>
      <span className="text-lg">{icons[alert.type]}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium leading-none truncate">{alert.title}</p>
        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{alert.message}</p>
      </div>
      <Button size="sm" variant="ghost" className="shrink-0 h-7 px-2">
        <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function ViralScoreBadge({ score }: { score: number }) {
  const color =
    score >= 80 ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' :
    score >= 60 ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' :
    'bg-muted text-muted-foreground';

  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', color)}>
      <Zap className="h-3 w-3" />
      {score}
    </span>
  );
}

function RecommendationBadge({ rec }: { rec: TopProduct['recommendation'] }) {
  const variants: Record<string, string> = {
    SCALE: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    TEST: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
    MONITOR: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    AVOID: 'bg-red-500/15 text-red-600 dark:text-red-400',
  };
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-xs font-medium', variants[rec])}>
      {rec}
    </span>
  );
}

// ─────────────────────────────────────────────
// MOCK DATA (replace with real API calls)
// ─────────────────────────────────────────────

const mockMetrics: DashboardMetrics = {
  revenue: { current: 68420, previous: 54200, growth: 26.2, projected30d: 82500 },
  profit: { current: 28936, margin: 42.3, growth: 18.7 },
  products: { total: 5, viral: 3, atRisk: 1 },
  alerts: [
    { id: '1', type: 'viral', title: 'Smartwatch Fit Ultra 3 viral', message: 'Crescimento de 89% no TikTok Shop nos últimos 7 dias. Momento ideal para aumentar estoque.', priority: 'critical', createdAt: '2024-01-15' },
    { id: '2', type: 'trend', title: 'Ring light com suporte emergindo', message: 'Tendência nova detectada: +210% no Google Trends. Avaliar adição ao catálogo.', priority: 'high', createdAt: '2024-01-15' },
    { id: '3', type: 'margin', title: 'Suporte magnético: margem caindo', message: 'Taxa do marketplace subiu 2%. Revisar precificação para manter margem alvo de 35%.', priority: 'normal', createdAt: '2024-01-14' },
    { id: '4', type: 'competitor', title: 'ElectroMax reduziu preço', message: 'Concorrente principal reduziu preço em 12%. Fone X12 pode perder posicionamento.', priority: 'high', createdAt: '2024-01-13' },
  ],
  topProducts: [
    { id: '1', name: 'Smartwatch Fit Ultra 3', viralScore: 91, revenue: 22350, margin: 44.1, trend: 'up', recommendation: 'SCALE' },
    { id: '2', name: 'Fone Bluetooth TWS Pro X12', viralScore: 87, revenue: 18920, margin: 42.3, trend: 'up', recommendation: 'SCALE' },
    { id: '3', name: 'Ring Light LED 26cm', viralScore: 82, revenue: 13440, margin: 41.2, trend: 'up', recommendation: 'SCALE' },
    { id: '4', name: 'Suporte Magnético Carro', viralScore: 74, revenue: 8720, margin: 38.7, trend: 'stable', recommendation: 'TEST' },
    { id: '5', name: 'Organizador Gaveta 6pcs', viralScore: 68, revenue: 4990, margin: 39.5, trend: 'down', recommendation: 'MONITOR' },
  ],
  revenueChart: Array.from({ length: 30 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (29 - i));
    const base = 1800 + i * 60;
    const revenue = base + Math.random() * 600 - 300;
    return {
      date: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      revenue: Math.round(revenue),
      profit: Math.round(revenue * 0.42),
      ...(i >= 25 ? { projected: Math.round(base * 1.15) } : {}),
    };
  }),
  categoryBreakdown: [
    { category: 'Wearables', revenue: 22350, products: 1 },
    { category: 'Eletrônicos', revenue: 18920, products: 1 },
    { category: 'Foto/Criadores', revenue: 13440, products: 1 },
    { category: 'Acessórios Auto', revenue: 8720, products: 1 },
    { category: 'Casa', revenue: 4990, products: 1 },
  ],
};

// ─────────────────────────────────────────────
// MAIN DASHBOARD PAGE
// ─────────────────────────────────────────────

export default function DashboardPage() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Replace with: useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/analytics/dashboard') })
  const metrics = mockMetrics;
  const loading = false;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await new Promise(r => setTimeout(r, 1000));
    setIsRefreshing(false);
  };

  return (
    <div className="flex flex-col gap-6 p-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Visão Executiva</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Atualizado agora — Janeiro 2024
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="gap-2"
        >
          <RefreshCw className={cn('h-4 w-4', isRefreshing && 'animate-spin')} />
          Atualizar
        </Button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard
          title="Faturamento (mês)"
          value={metrics.revenue.current}
          change={metrics.revenue.growth}
          icon={DollarSign}
          prefix="R$ "
          loading={loading}
        />
        <MetricCard
          title="Lucro líquido"
          value={metrics.profit.current}
          change={metrics.profit.growth}
          icon={TrendingUp}
          prefix="R$ "
          loading={loading}
        />
        <MetricCard
          title="Margem média"
          value={metrics.profit.margin}
          icon={Star}
          suffix="%"
          loading={loading}
        />
        <MetricCard
          title="Produtos virais"
          value={`${metrics.products.viral}/${metrics.products.total}`}
          icon={Zap}
          loading={loading}
        />
      </div>

      {/* Main content row */}
      <div className="grid gap-6 md:grid-cols-3">

        {/* Revenue chart - 2/3 */}
        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Faturamento e lucro — 30 dias
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={metrics.revenueChart} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/50" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} className="text-muted-foreground" />
                <YAxis tick={{ fontSize: 11 }} className="text-muted-foreground" />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                  formatter={(v: number) => [`R$ ${v.toLocaleString('pt-BR')}`, '']}
                />
                <Area type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2} fill="url(#gRevenue)" name="Faturamento" />
                <Area type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} fill="url(#gProfit)" name="Lucro" />
                <Area type="monotone" dataKey="projected" stroke="#6366f1" strokeWidth={1.5} strokeDasharray="4 4" fill="none" name="Projeção" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Alerts - 1/3 */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium text-muted-foreground">Alertas IA</CardTitle>
              <Badge variant="secondary">{metrics.alerts.length}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2">
              {metrics.alerts.map(alert => (
                <AlertCard key={alert.id} alert={alert} />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom row */}
      <div className="grid gap-6 md:grid-cols-5">

        {/* Top products table - 3/5 */}
        <Card className="md:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Produtos campeões
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {metrics.topProducts.map((product, i) => (
                <div key={product.id} className="flex items-center gap-3 px-6 py-3 hover:bg-muted/30 transition-colors cursor-pointer">
                  <span className="text-xs text-muted-foreground w-4">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      R$ {product.revenue.toLocaleString('pt-BR')} · {product.margin}% margem
                    </p>
                  </div>
                  <ViralScoreBadge score={product.viralScore} />
                  <RecommendationBadge rec={product.recommendation} />
                  {product.trend === 'up' && <TrendingUp className="h-4 w-4 text-emerald-500 shrink-0" />}
                  {product.trend === 'down' && <TrendingDown className="h-4 w-4 text-red-500 shrink-0" />}
                  {product.trend === 'stable' && <div className="h-4 w-4 shrink-0" />}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Category breakdown - 2/5 */}
        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Faturamento por categoria
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={metrics.categoryBreakdown} layout="vertical" margin={{ left: -10 }}>
                <XAxis type="number" tick={{ fontSize: 10 }} hide />
                <YAxis dataKey="category" type="category" tick={{ fontSize: 11 }} width={90} className="text-muted-foreground" />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                  formatter={(v: number) => [`R$ ${v.toLocaleString('pt-BR')}`, 'Faturamento']}
                />
                <Bar dataKey="revenue" fill="#6366f1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
