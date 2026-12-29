import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { EzTextInput } from '../ds';
import {
  activeOption,
  selectorList,
  selectorOption,
} from '../ds/selectorStyles';
import { useSelectorList } from '../ds/useSelectorList';
import { cn } from '../ds/utils';

const clockPattern = '([01][0-9]|2[0-3]):[0-5][0-9]';
const validTime = new RegExp('^' + clockPattern + '$');
const quarterHours = Array.from({ length: 96 }, (_, index) => {
  const hour = String(Math.floor(index / 4)).padStart(2, '0');
  return hour + ':' + String((index % 4) * 15).padStart(2, '0');
});

export function WorklogTimeField({
  edge,
  value,
  onChange,
  readOnly,
}: {
  edge: 'start' | 'end';
  value: string;
  onChange: (next: string) => void;
  readOnly: boolean;
}) {
  const label = edge === 'start' ? 'início' : 'término';
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const open = active !== null && !readOnly;
  const list = useSelectorList<HTMLUListElement>(open);
  // O cálculo e os atalhos recebem só horários completos, inclusive ao editar 24:00.
  const [partial, setPartial] = useState('');
  const text = value || partial;
  const selected = quarterHours.findIndex((time) => time >= value);
  const initial = selected < 0 ? quarterHours.length - 1 : selected;

  useLayoutEffect(() => {
    const menu = list.current;
    if (!open || active === null || !menu) return;
    const option = menu.children[active] as HTMLElement;
    // Manter opções anteriores e posteriores visíveis sem deslocar o formulário.
    menu.scrollTop =
      option.offsetTop - (menu.clientHeight - option.offsetHeight) / 2;
  }, [open, active, list]);

  function update(next: string) {
    const complete = validTime.test(next);
    setPartial(complete ? '' : next);
    onChange(complete ? next : '');
    setActive(null);
  }

  return (
    <div className="relative min-w-0 flex-1">
      <EzTextInput
        ref={input}
        data-testid={'worklog-' + edge + '-time-input'}
        aria-label={'Horário de ' + label}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? listId + '-' + active : undefined}
        className="[&_input]:min-w-0 [&_input]:pl-2.5 [&_input]:tabular-nums"
        value={text}
        inputMode="numeric"
        pattern={clockPattern}
        required
        readOnly={readOnly}
        placeholder="HH:mm"
        autoComplete="off"
        maxLength={5}
        hasError={text.length === 5 && !validTime.test(text)}
        onChange={(e) => {
          const raw = e.target.value;
          update(raw.replace(/^(\d{2})(\d{1,2})$/, '$1:$2'));
        }}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (readOnly) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setActive(
              active === null
                ? initial
                : Math.max(0, Math.min(quarterHours.length - 1, active + step)),
            );
          } else if (
            open &&
            active !== null &&
            (e.key === 'Escape' || e.key === 'Enter')
          ) {
            e.preventDefault();
            if (e.key === 'Enter') update(quarterHours[active]);
            else setActive(null);
          }
        }}
        rightIcon={
          readOnly ? (
            <Clock className="size-4" aria-hidden="true" />
          ) : (
            <button
              type="button"
              aria-label={'Escolher horário de ' + label}
              aria-expanded={open}
              aria-haspopup="listbox"
              aria-controls={open ? listId : undefined}
              className="ez-touch-target ez-focus-inset inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-brand-50 hover:text-brand-700 cursor-pointer"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                input.current?.focus();
                setActive(open ? null : initial);
              }}
            >
              <Clock className="size-4" aria-hidden="true" />
            </button>
          )
        }
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={'Sugestões de ' + label}
          ref={list}
          className={cn(
            selectorList,
            'rounded-control tabular-nums overscroll-contain',
          )}
          onMouseDown={(e) => e.preventDefault()}
        >
          {quarterHours.map((time, index) => (
            <li
              id={listId + '-' + index}
              key={time}
              role="option"
              aria-selected={value === time}
              className={cn(
                selectorOption,
                'justify-center hover:bg-gray-80',
                value === time && 'font-semibold text-brand-700',
                index === active && activeOption,
              )}
              onClick={() => update(time)}
            >
              {time}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
