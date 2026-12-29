import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { EzCalendar, EzTextInput } from '../ds';

function calendarDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + month + '-' + day;
}

// O dia do apontamento é civil. Uma conversão UTC poderia deslocá-lo no navegador.
function localDate(iso: string) {
  const date = new Date(iso + 'T12:00:00');
  return calendarDay(date) === iso ? date : undefined;
}

function displayDay(iso: string) {
  return iso.split('-').reverse().join('/');
}

export function WorklogDayField({
  value,
  onChange,
  readOnly,
}: {
  value: string;
  onChange: (next: string) => void;
  readOnly: boolean;
}) {
  const calendarId = useId();
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [partial, setPartial] = useState('');
  const [open, setOpen] = useState(false);
  const text = value ? displayDay(value) : partial;
  const invalid = !value && partial.length === 10;
  const visible = open && !readOnly;

  useLayoutEffect(() => {
    input.current?.setCustomValidity(
      invalid ? 'Informe uma data válida em dd/mm/aaaa.' : '',
    );
  }, [invalid]);
  useLayoutEffect(() => {
    if (visible) panel.current?.focus();
  }, [visible]);

  function edit(raw: string) {
    const next = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? displayDay(raw)
      : raw
          .replace(/^(\d{2})(\d)/, '$1/$2')
          .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');
    const iso = next.split('/').reverse().join('-');
    const valid = /^\d{2}\/\d{2}\/\d{4}$/.test(next) && localDate(iso);
    setPartial(valid ? '' : next);
    onChange(valid ? iso : '');
    setOpen(false);
  }

  function closeCalendar() {
    setOpen(false);
    input.current?.focus();
  }

  return (
    <div
      className="relative min-w-0 self-start"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (visible && event.key === 'Escape') {
          event.preventDefault();
          closeCalendar();
        }
      }}
    >
      <EzTextInput
        ref={input}
        id="worklog-day"
        label="Dia"
        required
        data-testid="worklog-day-input"
        className="[&_input]:min-w-0 [&_input]:tabular-nums"
        value={text}
        placeholder="dd/mm/aaaa"
        autoComplete="off"
        inputMode="numeric"
        maxLength={10}
        pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
        readOnly={readOnly}
        hasError={invalid}
        onChange={(event) => edit(event.target.value)}
        onKeyDown={(event) => {
          if (!readOnly && event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        rightIcon={
          readOnly ? (
            <Calendar className="size-4" aria-hidden="true" />
          ) : (
            <button
              type="button"
              aria-label="Escolher dia"
              aria-haspopup="dialog"
              aria-expanded={visible}
              aria-controls={visible ? calendarId : undefined}
              className="ez-touch-target ez-focus-inset inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-brand-50 hover:text-brand-700 cursor-pointer"
              onClick={() => setOpen(!visible)}
            >
              <Calendar className="size-4" aria-hidden="true" />
            </button>
          )
        }
      />
      {visible && (
        <EzCalendar
          ref={panel}
          id={calendarId}
          role="dialog"
          aria-label="Dia do apontamento"
          tabIndex={-1}
          className="absolute top-full left-0 z-50 mt-1 w-full md:w-72 shadow-popover [&_button]:max-w-full [&_.grid>div]:max-w-full [&_.grid>div]:text-gray-600 [&_.grid>div]:text-xs"
          value={localDate(value)}
          onSelectDate={(date) => {
            setPartial('');
            onChange(calendarDay(date));
            closeCalendar();
          }}
        />
      )}
    </div>
  );
}
