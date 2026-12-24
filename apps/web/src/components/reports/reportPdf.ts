import { formatHours } from './ReportsSortableTable';
import pdfMake from 'pdfmake/build/pdfmake';
import fonts from 'pdfmake/build/vfs_fonts';
import type { TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { FinancialReport, ReportCell } from './financialReports';
import { contractMoney, hoursLabel } from '../contracts/contractLabels';

pdfMake.addVirtualFileSystem(fonts);
function display(value: ReportCell, commercial: boolean, format?: string) {
  if (typeof value === 'string' || !format) return String(value);
  if (format.includes('R$')) return contractMoney(value);
  return commercial ? hoursLabel(value) : formatHours(Math.round(value * 60));
}
function table(report: FinancialReport) {
  const commercial = report.file === 'resultado-gerencial';
  const headings = commercial
    ? [
        'Contrato / Empresa',
        'Esforço',
        'Receita gerencial',
        'Custo conhecido',
        'Resultado estimado',
        'Observações',
      ]
    : report.columns.map((c) => c.label);
  const widths =
    report.file === 'carga-de-trabalho'
      ? ['*', 160]
      : commercial
        ? ['*', 99, 122, 82, 100, 155]
        : report.file === 'composicao'
          ? ['*', 68, 114, 72, 109, 48, 80, 56]
          : ['*', 64, 65, 66, 60, 60, 90, 72];
  const left = (i: number) =>
    i === 0 ||
    (commercial && i === 5) ||
    (report.file === 'composicao' && i < 5);
  function line(row: ReportCell[], index: number, total = false): TableCell[] {
    const v = row.map((value, i) =>
      display(value, commercial, report.columns[i].format),
    );
    const cells = commercial
      ? [
          [v[0], v[1], v[2]],
          [
            v[3],
            'Bonificação: ' + v[4],
            ...(v[5] === '—' ? [] : ['Restante: ' + v[5]]),
          ],
          [v[6], 'Fixa: ' + v[7], 'Incremental: ' + v[8]],
          [v[9]],
          [v[10]],
          [v[11]],
        ]
      : v.map((value) => [value]);
    return cells.map(([main, ...details], i) => ({
      stack: [
        { text: main, bold: total || i === 0 || (commercial && i === 4) },
        ...details.map((text) => ({ text, color: '#425D59', fontSize: 8 })),
      ],
      alignment: left(i) ? 'left' : 'right',
      fillColor: total ? '#D4EFE6' : index % 2 ? '#F1F7F5' : '#FFFFFF',
    }));
  }
  const header: TableCell[] = headings.map((text, i) => ({
    text,
    bold: true,
    color: '#FFFFFF',
    fillColor: '#096954',
    alignment: left(i) ? 'left' : 'right',
  }));
  const body = [header, ...report.rows.map((r, i) => line(r, i))];
  if (report.totals) body.push(line(report.totals, 0, true));
  return { widths, headerRows: 1, dontBreakRows: true, body };
}
export function generate(report: FinancialReport) {
  const definition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation:
      report.file === 'carga-de-trabalho' ? 'portrait' : 'landscape',
    pageMargins: [32, 36, 32, 44],
    info: { title: report.title, author: 'Aponta' },
    defaultStyle: { fontSize: 9, color: '#153B34', lineHeight: 1.18 },
    footer: (page, count) => ({
      margin: [32, 14],
      columns: [
        { text: 'Aponta   /   ' + report.title },
        { text: `Página ${page} de ${count}`, alignment: 'right' },
      ],
      color: '#49645D',
      fontSize: 8,
    }),
    content: [
      {
        text: 'APONTA     /     RELATÓRIOS',
        bold: true,
        color: '#096954',
        characterSpacing: 1,
      },
      { text: report.title, fontSize: 22, bold: true, margin: [0, 5, 0, 3] },
      { text: report.context, fontSize: 11, margin: [0, 0, 0, 15] },
      {
        table: table(report),
        layout: {
          vLineWidth: () => 0,
          hLineWidth: () => 0.5,
          hLineColor: () => '#D6E7E1',
          paddingTop: () => 7,
          paddingBottom: () => 7,
          paddingLeft: () => 6,
          paddingRight: () => 6,
        },
      },
      { text: report.note, margin: [0, 12, 0, 0], color: '#425D59' },
    ],
  };
  const detail = report.details;
  if (detail && Array.isArray(definition.content)) {
    definition.content.push(
      { text: detail.title, pageBreak: 'before', bold: true, fontSize: 18 },
      { text: detail.context, margin: [0, 5, 0, 10] },
      { table: table(detail), layout: 'lightHorizontalLines' },
      { text: detail.note, margin: [0, 12, 0, 0] },
    );
  }
  return pdfMake.createPdf(definition).getBlob();
}
