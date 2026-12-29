import { useSelectorList } from './useSelectorList';
import {
  selectorList,
  selectorOption,
  selectorLabel,
  activeOption,
} from './selectorStyles';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { fieldHeight, cn, searchKey } from './utils';

export interface EzSearchSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface EzSearchSelectProps {
  options: EzSearchSelectOption[];
  /** Valor escolhido; `''` quando não há escolha (o campo mostra o placeholder). */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  /** Rótulo visível, associado ao campo. Sem ele, passe `aria-label`. */
  label?: string;
  'aria-label'?: string;
  required?: boolean;
  hasError?: boolean;
  describedBy?: string;
  placeholder?: string;
  disabled?: boolean;
  /** `default` segue o EzSelect (42px); `compact` é o controle de 32px (44px de toque abaixo de `sm`). */
  variant?: 'default' | 'compact' | 'classic';
  className?: string;
}

/** Buscando, o campo mostra o que foi digitado e a escolha vira a dica; fora disso, a escolha. */
const fieldText = (
  query: string | null,
  chosenLabel: string | undefined,
  placeholder: string,
) =>
  query === null
    ? { value: chosenLabel ?? '', placeholder }
    : { value: query, placeholder: chosenLabel ?? placeholder };

const searchControlStyle = {
  classic: cn('rounded-none', fieldHeight.classic),
  compact: cn('rounded-[8px]', fieldHeight.compact),
  default: cn('rounded-[12px]', fieldHeight.standard),
};

const firstEnabled = (list: EzSearchSelectOption[]) =>
  list.findIndex((option) => !option.disabled);

/**
 * Estado da lista: `query` é `null` enquanto ninguém digita, e aí o campo mostra o rótulo
 * escolhido. Fechar (Esc, Tab, clique fora ou escolha) volta a `null`, então o texto
 * digitado nunca fica no campo sem virar escolha. Ao focar, `query` vira `''`: o campo
 * esvazia e a escolha aparece como placeholder, senão o que se digita entra depois do
 * rótulo ("Bruno Limaana") e a busca não acha nada (achado do QA no PR 714).
 */
function useSearchSelectList(
  options: EzSearchSelectOption[],
  value: string,
  onChange: (value: string) => void,
) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const visible = query
    ? options.filter((option) =>
        searchKey(option.label).includes(searchKey(query)),
      )
    : options;

  // Fechar (Esc, Enter, escolha, clique fora) deixa a busca vazia, e não nula: o foco pode
  // continuar no campo, e com o rótulo no valor o que se digita depois somava a ele
  // ("Ana Souzabru", 3ª devolução do QA no PR 714). Só sair do campo devolve o rótulo.
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const leave = () => {
    setOpen(false);
    setQuery(null);
  };
  const beginSearch = () => setQuery('');
  const openList = () => {
    const chosen = options.findIndex(
      (option) => option.value === value && !option.disabled,
    );
    setActive(chosen >= 0 ? chosen : firstEnabled(options));
    // Com o foco já no campo (depois de uma escolha ou de Esc), reabrir também zera a
    // busca; senão o texto digitado soma ao rótulo ("Ana Souzabru", 2ª devolução do QA).
    setQuery('');
    setOpen(true);
  };
  const type = (text: string) => {
    setQuery(text);
    setOpen(true);
    setActive(
      firstEnabled(
        options.filter((option) =>
          searchKey(option.label).includes(searchKey(text)),
        ),
      ),
    );
  };
  const choose = (index: number) => {
    const option = visible[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    close();
  };
  const step = (direction: 1 | -1) => {
    for (
      let i = active + direction;
      i >= 0 && i < visible.length;
      i += direction
    ) {
      if (!visible[i].disabled) return setActive(i);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!open) openList();
        else step(event.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter':
        if (!open) break;
        event.preventDefault();
        choose(active);
        break;
      case 'Escape':
        if (!open) break;
        event.stopPropagation();
        close();
        break;
      // Tab não precisa de caso: sair do campo dispara o onBlur, que fecha.
    }
  };

  return {
    open,
    query,
    active,
    visible,
    setActive,
    openList,
    close,
    type,
    choose,
    beginSearch,
    leave,
    onKeyDown,
  };
}

interface SearchSelectListboxProps {
  listId: string;
  name?: string;
  compact: boolean;
  value: string;
  visible: EzSearchSelectOption[];
  active: number;
  onActivate: (index: number) => void;
  onChoose: (index: number) => void;
}

/** A lista aberta, separada do campo para cada parte caber numa leitura. */
function SearchSelectListbox({
  listId,
  name,
  compact,
  value,
  visible,
  active,
  onActivate,
  onChoose,
}: SearchSelectListboxProps) {
  const listRef = useSelectorList<HTMLUListElement>(true);
  return (
    <ul
      id={listId}
      ref={listRef}
      role="listbox"
      aria-label={name}
      // Na lista inteira, e não só nas opções: apertar a barra de rolagem não tira o foco
      // do campo, e o onBlur não fecha a lista no meio da rolagem.
      onMouseDown={(event) => event.preventDefault()}
      className={cn(selectorList, compact ? 'rounded-[8px]' : 'rounded-[12px]')}
    >
      {visible.length === 0 ? (
        <li role="presentation" className="px-3 py-2 text-[13px] text-gray-500">
          Nenhum resultado encontrado
        </li>
      ) : (
        visible.map((option, index) => (
          <li
            key={option.value}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={option.value === value}
            aria-disabled={option.disabled || undefined}
            onMouseEnter={() => !option.disabled && onActivate(index)}
            onClick={() => onChoose(index)}
            className={cn(
              selectorOption,
              compact && 'text-[13px]',
              option.disabled
                ? 'cursor-not-allowed text-gray-400'
                : 'cursor-pointer text-gray-900',
              index === active && !option.disabled && activeOption,
              option.value === value && 'font-medium text-brand-700',
            )}
          >
            <span className={selectorLabel}>{option.label}</span>
            {option.value === value && (
              <Check
                className="w-4 h-4 shrink-0 text-brand-600"
                aria-hidden="true"
              />
            )}
          </li>
        ))
      )}
    </ul>
  );
}

/**
 * Ao focar, o campo esvazia e a escolha vira placeholder, que nem todo leitor de tela lê;
 * a descrição garante que a escolha atual seja anunciada (2ª devolução do QA no PR 714).
 */
function ChosenDescription({
  id,
  chosenLabel,
}: {
  id: string;
  chosenLabel?: string;
}) {
  return (
    <span id={id} className="sr-only">
      {chosenLabel ? `Escolhido: ${chosenLabel}` : ''}
    </span>
  );
}

function SearchSelectLabel({
  htmlFor,
  text,
  compact,
  disabled,
}: {
  htmlFor: string;
  text: string;
  compact: boolean;
  disabled?: boolean;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(
        compact ? 'text-[13px]' : 'text-[14px]',
        'font-medium leading-none mb-0.5',
        disabled ? 'text-gray-400' : 'text-gray-900',
      )}
    >
      {text}
    </label>
  );
}

/**
 * Aponta DS Search Select: escolha única com busca por trecho, para listas longas (agentes,
 * clientes). O EzSelect continua o seletor padrão; ele só pula pelo começo do rótulo e já está
 * perto do limite de tamanho, por isso a busca vive aqui (issue 713, #498). Padrão ARIA de
 * combobox com lista, como o EzMultiSelect.
 */
export function EzSearchSelect({
  options,
  value,
  onChange,
  id: idProp,
  label,
  'aria-label': ariaLabel,
  required,
  hasError,
  describedBy,
  placeholder = 'Selecione...',
  disabled,
  variant = 'default',
  className,
}: EzSearchSelectProps) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const listId = `${id}-listbox`;
  const compact = variant !== 'default';
  const anchorRef = useRef<HTMLDivElement>(null);
  const list = useSearchSelectList(options, value, onChange);
  const { open, close } = list;
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!anchorRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [open, close]);

  // Lista longa: a opção ativa pelo teclado precisa continuar visível.
  useEffect(() => {
    if (open)
      document
        .getElementById(`${listId}-${list.active}`)
        ?.scrollIntoView?.({ block: 'nearest' });
  }, [open, list.active, listId]);

  return (
    <div
      className={cn(
        'flex flex-col w-full',
        compact ? 'gap-1' : 'gap-1.5',
        className,
      )}
    >
      {label && (
        <SearchSelectLabel
          htmlFor={id}
          text={label}
          compact={compact}
          disabled={disabled}
        />
      )}
      <div ref={anchorRef} className="relative">
        <div
          className={cn(
            'relative flex items-center w-full overflow-hidden transition-colors border bg-surface border-gray-200 hover:border-gray-300',
            searchControlStyle[variant],
            'focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600',
            hasError && 'border-red-600 ring-1 ring-red-600',
            disabled && 'bg-gray-80 border-gray-200 cursor-not-allowed',
          )}
        >
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 h-4 w-4 text-gray-500"
          />
          <input
            id={id}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={
              open && list.active >= 0 ? `${listId}-${list.active}` : undefined
            }
            aria-label={label ? undefined : ariaLabel}
            aria-required={required}
            aria-invalid={hasError}
            aria-describedby={[`${id}-chosen`, describedBy]
              .filter(Boolean)
              .join(' ')}
            autoComplete="off"
            disabled={disabled}
            {...fieldText(list.query, selected?.label, placeholder)}
            onChange={(event) => list.type(event.target.value)}
            onFocus={list.beginSearch}
            onBlur={list.leave}
            onClick={() => !open && list.openList()}
            onKeyDown={list.onKeyDown}
            className={cn(
              'h-full w-full bg-transparent text-gray-900 outline-none placeholder:text-gray-400',
              compact ? 'pl-9 pr-7 text-[13px]' : 'pl-9 pr-9 text-[14px]',
              disabled && 'text-gray-400 cursor-not-allowed',
            )}
          />
          <ChosenDescription
            id={`${id}-chosen`}
            chosenLabel={selected?.label}
          />
          <ChevronDown
            className={cn(
              'pointer-events-none absolute text-gray-500',
              compact ? 'right-2 w-3.5 h-3.5' : 'right-3 w-4 h-4',
            )}
            aria-hidden="true"
          />
        </div>

        {open && (
          <SearchSelectListbox
            listId={listId}
            name={label ?? ariaLabel}
            compact={compact}
            value={value}
            visible={list.visible}
            active={list.active}
            onActivate={list.setActive}
            onChoose={list.choose}
          />
        )}
      </div>
    </div>
  );
}
