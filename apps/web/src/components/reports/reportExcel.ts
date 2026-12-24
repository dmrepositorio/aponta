import writeExcel, {
  type Row,
  type CellObject,
} from 'write-excel-file/browser';
import type { FinancialReport, ReportCell } from './financialReports';

export function generate(report: FinancialReport) {
  const { title, columns, rows, context, note, totals } = report;
  function banner(value: string, primary = false): Row {
    return [
      {
        value,
        columnSpan: columns.length,
        height: primary ? 34 : 26,
        alignVertical: 'center',
        indent: 1,
        fontSize: primary ? 16 : 11,
        fontWeight: 'bold',
        textColor: primary ? '#FFFFFF' : '#164638',
        backgroundColor: primary ? '#103D35' : '#E5F4EF',
        wrap: true,
      },
      ...columns.slice(1).map(() => null),
    ];
  }
  function line(values: ReportCell[], index: number, total = false): Row {
    return values.map((value, i): CellObject => ({
      ...(typeof value === 'number'
        ? { value, type: Number, format: columns[i].format }
        : { value, type: String, wrap: true }),
      alignVertical: 'center',
      height: total ? 30 : undefined,
      fontWeight: total ? 'bold' : undefined,
      textColor: '#163A35',
      backgroundColor: total ? '#D4EFE6' : index % 2 ? '#F1F7F5' : '#FFFFFF',
      bottomBorderStyle: 'thin',
      bottomBorderColor: '#D6E7E1',
    }));
  }
  const header: Row = columns.map(({ label }) => ({
    value: label,
    height: 32,
    alignVertical: 'center',
    backgroundColor: '#096954',
    fontWeight: 'bold',
    textColor: '#FFFFFF',
    wrap: true,
  }));
  const sheet = [
    banner('Aponta   /   ' + title, true),
    banner(context),
    header,
    ...rows.map((row, i) => line(row, i)),
  ];
  if (totals) sheet.push(line(totals, 0, true));
  sheet.push(banner(note));
  return writeExcel(
    sheet,
    {
      sheet: title,
      orientation: 'landscape',
      showGridLines: false,
      columns: columns.map(({ width }) => ({ width })),
      stickyRowsCount: 3,
      stickyColumnsCount: 1,
      autoFilter: {
        from: { row: 3, column: 1 },
        to: { row: 3 + rows.length, column: columns.length },
      },
    },
    // A CSP de produção bloqueia os workers blob usados para comprimir XML grande.
    { worker: false },
  ).toBlob();
}
