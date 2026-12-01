// Índice lateral da Central de Documentação. Só recebe props: a seção ativa, a busca e o `go` ficam na
// página, porque o seletor da área de conteúdo e o observador de rolagem os usam também
// (issue 647, divisão da DocsPage sem mudar comportamento).
import type { ReactNode } from 'react';
import {
  BookOpen,
  Compass,
  HelpCircle,
  KeyRound,
  Bot,
  Ticket,
  Lock,
  Briefcase,
  BarChart,
  BookMarked,
} from 'lucide-react';
import type { DocSection, Go, SectionId } from './docsPageTypes';

interface NavGroup {
  label: string;
  ids: SectionId[];
}

const NAV: NavGroup[] = [
  { label: 'Conceitos', ids: ['conceitos'] },
  {
    label: 'Módulos do Sistema',
    ids: ['tickets', 'relatorios', 'cofre', 'contratos', 'conhecimento'],
  },
  { label: 'FAQ', ids: ['faq'] },
  { label: 'Integrações', ids: ['api', 'mcp'] },
];

const NAV_ICONS: Record<SectionId, ReactNode> = {
  conceitos: <Compass className="h-4 w-4" />,
  tickets: <Ticket className="h-4 w-4" />,
  relatorios: <BarChart className="h-4 w-4" />,
  cofre: <Lock className="h-4 w-4" />,
  contratos: <Briefcase className="h-4 w-4" />,
  conhecimento: <BookMarked className="h-4 w-4" />,
  faq: <HelpCircle className="h-4 w-4" />,
  api: <KeyRound className="h-4 w-4" />,
  mcp: <Bot className="h-4 w-4" />,
};

export function DocsPageNav({
  visible,
  activeVisible,
  go,
}: {
  visible: DocSection[];
  activeVisible: SectionId | undefined;
  go: Go;
}) {
  return (
    <nav
      aria-label="Índice da documentação"
      className="hidden w-60 flex-shrink-0 lg:block"
    >
      <div className="sticky top-0 space-y-6">
        <div className="flex items-center gap-2 text-lg font-bold">
          <BookOpen className="h-5 w-5" aria-hidden="true" /> Documentação
        </div>
        {NAV.map((group) => {
          const items = visible.filter((section) =>
            group.ids.includes(section.id),
          );
          if (items.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="mb-1 px-3 text-xs font-semibold uppercase text-gray-500">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {items.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      aria-current={
                        activeVisible === section.id ? 'location' : undefined
                      }
                      onClick={(event) => {
                        event.preventDefault();
                        go(section.id);
                      }}
                      className={
                        'flex items-center gap-3 px-3 py-2.5 rounded-[8px] transition-colors font-medium text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ' +
                        (activeVisible === section.id
                          ? 'bg-brand-100 text-brand-700'
                          : 'text-gray-700 hover:bg-gray-80 hover:text-gray-900')
                      }
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center"
                        aria-hidden="true"
                      >
                        {NAV_ICONS[section.id]}
                      </span>
                      <span className="truncate flex-1 text-left">
                        {section.navLabel}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );
}
