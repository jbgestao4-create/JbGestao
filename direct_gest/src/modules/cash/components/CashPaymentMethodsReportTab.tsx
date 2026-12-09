import { useMemo, useState } from 'react';
import {
  Banknote,
  BarChart3,
  Clock,
  CreditCard,
  Download,
  FileText,
  Printer,
  QrCode,
  Wallet,
} from 'lucide-react';
import { Button } from '@shared/components/ui/Button';
import { Card, CardContent } from '@shared/components/ui/Card';
import { formatCurrency } from '@shared/utils/monetary';
import type { PaymentMethod, SaleListItem } from '@modules/sales/services/sales.service';

interface MarketplaceApprovedOrderLite {
  id: string;
  total: number;
  paymentMethod: string;
}

interface CashPaymentMethodsReportTabProps {
  allOrgSales: SaleListItem[];
  marketplaceApprovedOrders: MarketplaceApprovedOrderLite[];
  organizationName?: string;
}

type PeriodPreset = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom';
type PaymentMethodKey = PaymentMethod | 'boleto';

const METHOD_META: Record<
  PaymentMethodKey,
  {
    label: string;
    color: string;
    barColor: string;
    badgeClass: string;
  }
> = {
  money: {
    label: 'Dinheiro',
    color: 'text-emerald-700 dark:text-emerald-400',
    barColor: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60',
  },
  pix: {
    label: 'PIX',
    color: 'text-teal-700 dark:text-teal-400',
    barColor: 'bg-teal-500',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-900/60',
  },
  credit_card: {
    label: 'Cartão de Crédito',
    color: 'text-blue-700 dark:text-blue-400',
    barColor: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/60',
  },
  debit_card: {
    label: 'Cartão de Débito',
    color: 'text-indigo-700 dark:text-indigo-400',
    barColor: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/60',
  },
  on_credit: {
    label: 'Crediário / A Prazo',
    color: 'text-amber-700 dark:text-amber-400',
    barColor: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60',
  },
  boleto: {
    label: 'Boleto (Marketplace)',
    color: 'text-purple-700 dark:text-purple-400',
    barColor: 'bg-purple-500',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900/60',
  },
  other: {
    label: 'Outros',
    color: 'text-zinc-700 dark:text-zinc-300',
    barColor: 'bg-zinc-500',
    badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

function MethodIcon({ method }: { method: PaymentMethodKey }) {
  switch (method) {
    case 'money':
      return <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case 'pix':
      return <QrCode className="h-4 w-4 text-teal-600 dark:text-teal-400" />;
    case 'credit_card':
    case 'debit_card':
      return <CreditCard className="h-4 w-4 text-blue-600 dark:text-blue-400" />;
    case 'boleto':
      return <FileText className="h-4 w-4 text-purple-600 dark:text-purple-400" />;
    default:
      return <Wallet className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
  }
}

interface NormalizedRow {
  id: string;
  saleNumber: string;
  customerName: string;
  createdAt: string | null;
  method: PaymentMethodKey;
  installments: number;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  pendingSettlement: boolean;
  settlementDate: Date | null;
}

export function CashPaymentMethodsReportTab({
  allOrgSales,
  marketplaceApprovedOrders,
  organizationName,
}: CashPaymentMethodsReportTabProps) {
  const [period, setPeriod] = useState<PeriodPreset>('30d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<'all' | PaymentMethodKey>('all');

  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const filteredRows = useMemo<NormalizedRow[]>(() => {
    const now = new Date();
    let fromTime: number | null = null;
    let toTime: number | null = null;

    if (period === 'today') {
      fromTime = todayStart.getTime();
    } else if (period === '7d') {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - 6);
      fromTime = d.getTime();
    } else if (period === '30d') {
      const d = new Date(todayStart);
      d.setDate(d.getDate() - 29);
      fromTime = d.getTime();
    } else if (period === 'month') {
      fromTime = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    } else if (period === 'custom') {
      if (startDate) {
        const [y, m, day] = startDate.split('-').map(Number);
        fromTime = new Date(y, (m || 1) - 1, day || 1, 0, 0, 0, 0).getTime();
      }
      if (endDate) {
        const [y, m, day] = endDate.split('-').map(Number);
        toTime = new Date(y, (m || 1) - 1, day || 1, 23, 59, 59, 999).getTime();
      }
    }

    const rows: NormalizedRow[] = [];

    for (const s of allOrgSales) {
      if (fromTime !== null || toTime !== null) {
        const ts = s.createdAt ? new Date(s.createdAt).getTime() : 0;
        if (fromTime !== null && ts < fromTime) continue;
        if (toTime !== null && ts > toTime) continue;
      }

      const method: PaymentMethodKey = s.paymentMethod || 'money';
      if (selectedMethod !== 'all' && method !== selectedMethod) continue;

      const grossAmount = parseFloat(s.total) || 0;
      const isCard = method === 'credit_card' || method === 'debit_card';
      const parsedNet =
        isCard && s.cardFee?.netAmount !== undefined && s.cardFee?.netAmount !== null && s.cardFee.netAmount !== ''
          ? parseFloat(s.cardFee.netAmount)
          : NaN;
      const netAmount = Number.isFinite(parsedNet) ? parsedNet : grossAmount;
      const parsedFee =
        isCard && s.cardFee?.feeAmount !== undefined && s.cardFee?.feeAmount !== null && s.cardFee.feeAmount !== ''
          ? parseFloat(s.cardFee.feeAmount)
          : Math.max(0, grossAmount - netAmount);
      const feeAmount = Number.isFinite(parsedFee) ? parsedFee : 0;

      const settlementDays = isCard ? Math.max(0, Number(s.cardFee?.settlementDays ?? 0) || 0) : 0;
      let settlementDate: Date | null = null;
      let pendingSettlement = false;

      if (isCard && settlementDays > 0 && s.createdAt) {
        const saleDate = new Date(s.createdAt);
        settlementDate = new Date(
          saleDate.getFullYear(),
          saleDate.getMonth(),
          saleDate.getDate() + settlementDays,
        );
        if (settlementDate > todayStart) {
          pendingSettlement = true;
        }
      }

      rows.push({
        id: s.id,
        saleNumber: s.saleNumber,
        customerName: s.customerName || 'Consumidor Final',
        createdAt: s.createdAt,
        method,
        installments: method === 'credit_card' ? Math.max(1, Number(s.cardFee?.installments ?? 1) || 1) : 1,
        grossAmount,
        feeAmount,
        netAmount,
        pendingSettlement,
        settlementDate,
      });
    }

    // Pedidos aprovados do Marketplace (incluídos quando período é "all" para consistência com Saldo em Conta)
    if (period === 'all') {
      for (const o of marketplaceApprovedOrders) {
        const method: PaymentMethodKey = o.paymentMethod === 'boleto' ? 'boleto' : 'pix';
        if (selectedMethod !== 'all' && method !== selectedMethod) continue;
        rows.push({
          id: `mkt-${o.id}`,
          saleNumber: `MKT-${o.id.slice(0, 8).toUpperCase()}`,
          customerName: 'Pedido Marketplace',
          createdAt: null,
          method,
          installments: 1,
          grossAmount: o.total,
          feeAmount: 0,
          netAmount: o.total,
          pendingSettlement: false,
          settlementDate: null,
        });
      }
    }

    return rows.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
  }, [allOrgSales, marketplaceApprovedOrders, period, startDate, endDate, selectedMethod, todayStart]);

  const summaryByMethod = useMemo(() => {
    const order: PaymentMethodKey[] = ['money', 'pix', 'credit_card', 'debit_card', 'on_credit', 'boleto', 'other'];
    const map = new Map<
      PaymentMethodKey,
      {
        method: PaymentMethodKey;
        count: number;
        gross: number;
        fees: number;
        net: number;
        future: number;
      }
    >();

    for (const m of order) {
      map.set(m, { method: m, count: 0, gross: 0, fees: 0, net: 0, future: 0 });
    }

    for (const r of filteredRows) {
      const bucket = map.get(r.method);
      if (!bucket) continue;
      bucket.count += 1;
      bucket.gross += r.grossAmount;
      bucket.fees += r.feeAmount;
      bucket.net += r.netAmount;
      if (r.pendingSettlement) {
        bucket.future += r.netAmount;
      }
    }

    return order
      .map((m) => map.get(m)!)
      .filter((b) => b.count > 0 || (selectedMethod !== 'all' && b.method === selectedMethod));
  }, [filteredRows, selectedMethod]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        acc.count += 1;
        acc.gross += r.grossAmount;
        acc.fees += r.feeAmount;
        acc.net += r.netAmount;
        if (r.pendingSettlement) acc.future += r.netAmount;
        return acc;
      },
      { count: 0, gross: 0, fees: 0, net: 0, future: 0 },
    );
  }, [filteredRows]);

  const handleExportCsv = () => {
    const header = [
      'Forma de Pagamento',
      'Qtd Vendas',
      'Participacao (%)',
      'Valor Bruto',
      'Taxas',
      'Valor Liquido',
      'A Compensar (Futuro)',
    ];
    const lines = [
      header.join(';'),
      ...summaryByMethod.map((row) => {
        const share = totals.gross > 0 ? ((row.gross / totals.gross) * 100).toFixed(2) : '0.00';
        return [
          METHOD_META[row.method].label,
          String(row.count),
          `${share.replace('.', ',')}%`,
          row.gross.toFixed(2).replace('.', ','),
          row.fees.toFixed(2).replace('.', ','),
          row.net.toFixed(2).replace('.', ','),
          row.future.toFixed(2).replace('.', ','),
        ].join(';');
      }),
      [
        'TOTAL GERAL',
        String(totals.count),
        '100,00%',
        totals.gross.toFixed(2).replace('.', ','),
        totals.fees.toFixed(2).replace('.', ','),
        totals.net.toFixed(2).replace('.', ','),
        totals.future.toFixed(2).replace('.', ','),
      ].join(';'),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-formas-pagamento-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho e Filtros */}
      <Card className="rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Relatório por Forma de Pagamento
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Consolidado de vendas, taxas de maquininha, valor líquido e saldo futuro a compensar
                {organizationName ? ` • ${organizationName}` : ''}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={summaryByMethod.length === 0}
                className="gap-1.5"
              >
                <Download className="h-4 w-4" />
                Exportar CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="gap-1.5"
              >
                <Printer className="h-4 w-4" />
                Imprimir
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 pt-1 border-t border-zinc-100 dark:border-zinc-800">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                Período
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'today', label: 'Hoje' },
                    { id: '7d', label: '7 dias' },
                    { id: '30d', label: '30 dias' },
                    { id: 'month', label: 'Este mês' },
                    { id: 'all', label: 'Tudo' },
                    { id: 'custom', label: 'Personalizado' },
                  ] as { id: PeriodPreset; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriod(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      period === opt.id
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {period === 'custom' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Data inicial
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                    Data final
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>
              </>
            )}

            <div className="ml-auto">
              <label className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1">
                Filtrar forma de pagamento
              </label>
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value as 'all' | PaymentMethodKey)}
                className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="all">Todas as formas</option>
                <option value="money">Dinheiro</option>
                <option value="pix">PIX</option>
                <option value="credit_card">Cartão de Crédito</option>
                <option value="debit_card">Cartão de Débito</option>
                <option value="on_credit">Crediário / A Prazo</option>
                <option value="boleto">Boleto (Marketplace)</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPIs Consolidados do Período */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <CardContent className="p-4">
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Total Bruto ({totals.count} {totals.count === 1 ? 'venda' : 'vendas'})
            </span>
            <p className="mt-1.5 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {formatCurrency(totals.gross)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-rose-200/80 bg-rose-50/40 shadow-xs dark:border-rose-900/50 dark:bg-rose-950/20">
          <CardContent className="p-4">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              Taxas de Cartão Descontadas
            </span>
            <p className="mt-1.5 text-xl font-bold text-rose-700 dark:text-rose-300">
              - {formatCurrency(totals.fees)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 shadow-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <CardContent className="p-4">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Total Líquido (Valor Real)
            </span>
            <p className="mt-1.5 text-xl font-bold text-emerald-700 dark:text-emerald-300">
              {formatCurrency(totals.net)}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-amber-200/80 bg-amber-50/40 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/20">
          <CardContent className="p-4">
            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              A Compensar (Saldo Futuro)
            </span>
            <p className="mt-1.5 text-xl font-bold text-amber-800 dark:text-amber-200">
              {formatCurrency(totals.future)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabela Consolidada por Forma de Pagamento */}
      <Card className="rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <CardContent className="p-0">
          <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Resumo por Forma de Pagamento
            </h4>
          </div>
          {summaryByMethod.length === 0 ? (
            <div className="p-10 text-center text-zinc-400">
              <BarChart3 className="mx-auto h-10 w-10 stroke-1" />
              <p className="mt-2 text-sm font-semibold">
                Nenhuma venda encontrada para o período e filtro selecionados.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-3.5">Forma de Pagamento</th>
                    <th className="p-3.5 text-center">Qtd. Vendas</th>
                    <th className="p-3.5">Participação</th>
                    <th className="p-3.5 text-right">Valor Bruto</th>
                    <th className="p-3.5 text-right">Taxas</th>
                    <th className="p-3.5 text-right">Valor Líquido</th>
                    <th className="p-3.5 text-right">A Compensar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {summaryByMethod.map((row) => {
                    const share = totals.gross > 0 ? (row.gross / totals.gross) * 100 : 0;
                    const meta = METHOD_META[row.method];
                    return (
                      <tr key={row.method} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                        <td className="p-3.5 font-semibold text-zinc-900 dark:text-zinc-100">
                          <div className="flex items-center gap-2">
                            <MethodIcon method={row.method} />
                            <span>{meta.label}</span>
                          </div>
                        </td>
                        <td className="p-3.5 text-center font-medium text-zinc-700 dark:text-zinc-300">
                          {row.count}
                        </td>
                        <td className="p-3.5 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                              <div
                                className={`h-full rounded-full ${meta.barColor}`}
                                style={{ width: `${Math.min(100, Math.max(0, share))}%` }}
                              />
                            </div>
                            <span className="w-11 text-right font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                              {share.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 text-right font-semibold text-zinc-900 dark:text-zinc-100">
                          {formatCurrency(row.gross)}
                        </td>
                        <td className="p-3.5 text-right font-medium text-rose-600 dark:text-rose-400">
                          {row.fees > 0 ? `- ${formatCurrency(row.fees)}` : '—'}
                        </td>
                        <td className="p-3.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.net)}
                        </td>
                        <td className="p-3.5 text-right font-semibold text-amber-700 dark:text-amber-400">
                          {row.future > 0 ? formatCurrency(row.future) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-zinc-50 font-bold text-zinc-900 dark:bg-zinc-800/80 dark:text-zinc-100 border-t-2 border-zinc-200 dark:border-zinc-700">
                  <tr>
                    <td className="p-3.5">TOTAL GERAL</td>
                    <td className="p-3.5 text-center">{totals.count}</td>
                    <td className="p-3.5 font-mono text-[11px]">100.0%</td>
                    <td className="p-3.5 text-right">{formatCurrency(totals.gross)}</td>
                    <td className="p-3.5 text-right text-rose-600 dark:text-rose-400">
                      {totals.fees > 0 ? `- ${formatCurrency(totals.fees)}` : '—'}
                    </td>
                    <td className="p-3.5 text-right text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(totals.net)}
                    </td>
                    <td className="p-3.5 text-right text-amber-700 dark:text-amber-400">
                      {totals.future > 0 ? formatCurrency(totals.future) : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detalhamento das Vendas do Período */}
      {filteredRows.length > 0 && (
        <Card className="rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <CardContent className="p-0">
            <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Detalhamento de Lançamentos ({filteredRows.length})
              </h4>
            </div>
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-zinc-50 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-3">Data / Hora</th>
                    <th className="p-3">Venda</th>
                    <th className="p-3">Cliente</th>
                    <th className="p-3">Forma de Pagamento</th>
                    <th className="p-3 text-right">Bruto</th>
                    <th className="p-3 text-right">Taxa</th>
                    <th className="p-3 text-right">Líquido</th>
                    <th className="p-3 text-center">Compensação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredRows.map((row) => {
                    const meta = METHOD_META[row.method];
                    return (
                      <tr key={row.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                        <td className="p-3 whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                          {row.createdAt
                            ? new Date(row.createdAt).toLocaleString('pt-BR', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                            : '—'}
                        </td>
                        <td className="p-3 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                          {row.saleNumber}
                        </td>
                        <td className="p-3 text-zinc-700 dark:text-zinc-300 truncate max-w-[180px]">
                          {row.customerName}
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                            {row.method === 'credit_card' && row.installments >= 2
                              ? ` (${row.installments}x)`
                              : ''}
                          </span>
                        </td>
                        <td className="p-3 text-right font-medium text-zinc-800 dark:text-zinc-200">
                          {formatCurrency(row.grossAmount)}
                        </td>
                        <td className="p-3 text-right text-rose-600 dark:text-rose-400">
                          {row.feeAmount > 0 ? `- ${formatCurrency(row.feeAmount)}` : '—'}
                        </td>
                        <td className="p-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(row.netAmount)}
                        </td>
                        <td className="p-3 text-center">
                          {row.pendingSettlement && row.settlementDate ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              {row.settlementDate.toLocaleDateString('pt-BR')}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Disponível
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
