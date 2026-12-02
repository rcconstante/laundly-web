import { useLocale, useMoney } from "../../shared/i18n/LocaleProvider";
import { paymentsFor, type Branch } from './domain/model';
import './report-charts.css';

export type ReportChartsProps = { branches: Branch[]; from?: number; to?: number };

type Row = { label: string; value: number };

function Chart({ title, description, rows, format }: { title: string; description: string; rows: Row[]; format: (value: number) => string }) {
  const { t } = useLocale();
  const max = Math.max(0, ...rows.map((row) => Math.abs(row.value)));
  return <section className="report-chart" aria-label={title}>
    <h3>{title}</h3><p>{description}</p>
    {rows.length ? <ul className="report-chart__rows">{rows.map((row) => <li key={row.label}>
      <div className="report-chart__label"><span>{row.label}</span><strong>{format(row.value)}</strong></div>
      <div className="report-chart__track" aria-hidden="true"><div className="report-chart__bar" style={{ width: `${max ? Math.abs(row.value) / max * 100 : 0}%` }} /></div>
    </li>)}</ul> : <p className="report-chart__empty">{t("No records in this period.")}</p>}
  </section>;
}

export function ReportCharts({ branches, from, to }: ReportChartsProps) {
  const { t } = useLocale();
  const money = useMoney(branches[0]?.region?.currency);
  const inRange = (date: string) => { const time = Date.parse(date); return Number.isFinite(time) && (from === undefined || time >= from) && (to === undefined || time <= to); };
  const loads = branches.flatMap((branch) => branch.loads.filter((load) => inRange(load.createdAt)));
  const payments = branches.flatMap((branch) => branch.loads.flatMap(paymentsFor)).filter((payment) => inRange(payment.at));
  const sum = (entries: [string, number][]) => {
    const totals = new Map<string, number>();
    entries.forEach(([key, value]) => totals.set(key, (totals.get(key) ?? 0) + value));
    return Array.from(totals, ([label, value]) => ({ label, value }));
  };
  const revenue = sum(payments.map((payment) => [payment.at.slice(0, 10), payment.cents])).sort((a, b) => a.label.localeCompare(b.label));
  const services = sum(loads.map((load) => [load.serviceName, 1])).sort((a, b) => b.value - a.value);
  const methods = sum(payments.filter((payment) => payment.cents > 0).map((payment) => [payment.method, payment.cents]));
  const total = methods.reduce((value, row) => value + row.value, 0);
  const activity = branches.map((branch) => ({ label: branch.name, value: branch.loads.filter((load) => inRange(load.createdAt)).length })).filter((row) => row.value > 0);
  const orderCount = (value: number) => `${value} ${value === 1 ? 'order' : 'orders'}`;
  return <div className="report-charts">
    <Chart title={t("Revenue trend")} description={t("Net payments by date, including refunds.")} rows={revenue} format={money} />
    <Chart title={t("Popular services")} description={t("Orders by service, including cancelled orders.")} rows={services} format={orderCount} />
    <Chart title={t("Payment methods")} description={t("Share of positive payments; refunds excluded.")} rows={methods} format={(value) => `${(value / total * 100).toFixed(1)}% (${money(value)})`} />
    <Chart title={t("Branch activity")} description={t("Orders created by branch, including cancelled orders.")} rows={activity} format={orderCount} />
  </div>;
}
