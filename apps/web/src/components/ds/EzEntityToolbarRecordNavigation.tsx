import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from './utils';

interface EzEntityToolbarRecordNavigationProps {
  onPrevious?: () => void;
  hasPrevious: boolean;
  onNext?: () => void;
  hasNext: boolean;
}

/** Botões de Navegação Anterior / Próximo */
export function EzEntityToolbarRecordNavigation({
  onPrevious,
  hasPrevious,
  onNext,
  hasNext,
}: EzEntityToolbarRecordNavigationProps) {
  return (
    <div className="inline-flex items-center rounded-[6px] border border-gray-200 bg-surface">
      <button
        type="button"
        data-testid="ez-toolbar-previous-button"
        aria-label="Registro anterior"
        title="Registro anterior"
        disabled={!hasPrevious}
        onClick={onPrevious}
        className={cn(
          'max-sm:min-h-11 max-sm:min-w-11',
          'inline-flex items-center justify-center h-[30px] w-[30px] rounded-l-[5px] text-gray-600 hover:bg-gray-50 transition-colors',
          !hasPrevious && 'opacity-40 cursor-not-allowed hover:bg-surface',
        )}
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <span className="w-px h-4 bg-gray-200" />
      <button
        type="button"
        data-testid="ez-toolbar-next-button"
        aria-label="Próximo registro"
        title="Próximo registro"
        disabled={!hasNext}
        onClick={onNext}
        className={cn(
          'max-sm:min-h-11 max-sm:min-w-11',
          'inline-flex items-center justify-center h-[30px] w-[30px] rounded-r-[5px] text-gray-600 hover:bg-gray-50 transition-colors',
          !hasNext && 'opacity-40 cursor-not-allowed hover:bg-surface',
        )}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
