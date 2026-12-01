import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { EzPageHeader, EzPageLayout } from '../components/ds';
import type { Go, SectionId } from '../components/docs/docsPageTypes';
import { SECTIONS } from '../components/docs/docsPageSections';
import {
  SEARCH_TEXT,
  SECTION_IDS,
  isSectionId,
  normalize,
  scrollToSection,
} from '../components/docs/docsPageSearch';
import { DocsPageNav } from '../components/docs/DocsPageNav';
import { DocsPageContent } from '../components/docs/DocsPageContent';

/** Tempo em que o observador não mexe no item ativo depois de um clique (scroll programático). */
const CLICK_LOCK_MS = 1000;

export function DocsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const hashId = location.hash.replace(/^#/, '');
  const [active, setActive] = useState<SectionId>(
    isSectionId(hashId) ? hashId : 'conceitos',
  );
  const [query, setQuery] = useState('');
  const lockUntil = useRef(0);
  const pendingScroll = useRef<SectionId | null>(null);

  const term = normalize(query.trim());
  const visible = SECTIONS.filter(
    (section) => !term || SEARCH_TEXT[section.id].includes(term),
  );
  const visibleKey = visible.map((section) => section.id).join(',');
  const activeVisible = visible.some((section) => section.id === active)
    ? active
    : visible[0]?.id;

  const go: Go = (id) => {
    lockUntil.current = Date.now() + CLICK_LOCK_MS;
    setActive(id);
    navigate({ hash: `#${id}` }, { replace: true });
    if (document.getElementById(id)) {
      scrollToSection(id);
      return;
    }
    // A seção está oculta pela busca: limpa o filtro e rola quando ela voltar ao DOM.
    pendingScroll.current = id;
    setQuery('');
  };

  // Abre na seção indicada pelo hash da URL (link direto para uma seção).
  useEffect(() => {
    if (isSectionId(hashId)) {
      lockUntil.current = Date.now() + CLICK_LOCK_MS;
      scrollToSection(hashId);
    }
    // Só na montagem: depois disso o hash é consequência dos cliques.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = pendingScroll.current;
    if (id && document.getElementById(id)) {
      pendingScroll.current = null;
      scrollToSection(id);
    }
  }, [visibleKey]);

  // O item ativo acompanha a seção que entra na faixa superior da área visível.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < lockUntil.current) return;
        const inView = entries
          .filter(
            (entry) => entry.isIntersecting && isSectionId(entry.target.id),
          )
          .map((entry) => entry.target.id as SectionId)
          .sort((a, b) => SECTION_IDS.indexOf(a) - SECTION_IDS.indexOf(b));
        if (inView[0]) setActive(inView[0]);
      },
      { rootMargin: '0px 0px -60% 0px' },
    );
    visibleKey.split(',').forEach((id) => {
      const element = id ? document.getElementById(id) : null;
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [visibleKey]);

  return (
    <EzPageLayout header={<EzPageHeader title="Central de Documentação" />}>
      <div className="flex gap-8">
        <DocsPageNav visible={visible} activeVisible={activeVisible} go={go} />

        <DocsPageContent
          visible={visible}
          activeVisible={activeVisible}
          go={go}
          query={query}
          setQuery={setQuery}
        />
      </div>
    </EzPageLayout>
  );
}

export default DocsPage;
