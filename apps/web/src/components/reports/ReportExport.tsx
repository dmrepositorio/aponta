import { useState, useRef } from 'react';
import { EzButton } from '../ds';
import { EzDataExporter } from '../ds/EzDataExporter';
import type { FinancialReport } from './financialReports';

export function ReportExport({
  count,
  report,
}: {
  count: number;
  report: () => FinancialReport;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  async function download(format: string) {
    try {
      const snapshot = report();
      const pdf = format === 'pdf';
      const writer = pdf
        ? await import('./reportPdf.js')
        : await import('./reportExcel.js');
      const blob = await writer.generate(snapshot);
      if (!button.current?.isConnected) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = snapshot.file + (pdf ? '.pdf' : '.xlsx');
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      link.click();
    } catch {
      throw new Error('Não foi possível gerar o arquivo. Tente novamente.');
    }
  }
  return (
    <>
      <EzButton
        ref={button}
        variant="secondary"
        size="small"
        onClick={() => setOpen(true)}
      >
        Exportar relatório
      </EzButton>
      {open && (
        <EzDataExporter
          isOpen
          onClose={() => setOpen(false)}
          formats={['pdf', 'excel']}
          scopes={[{ value: 'all', label: 'Linhas exibidas' }]}
          totalCount={count}
          onExport={download}
        />
      )}
    </>
  );
}
