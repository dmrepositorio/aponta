import { useRef, useState, type PointerEvent } from 'react';
import { EzAlert, EzButton, EzCheck, EzModal, EzTextInput } from '../ds';

export type Ink = [number, number][][];
type PadEvent = PointerEvent<SVGSVGElement>;

function position(event: PadEvent): [number, number] {
  const box = event.currentTarget.getBoundingClientRect();
  const scale = (value: number, size: number, max: number) =>
    Math.round(Math.min(1, Math.max(0, value / size)) * max);
  return [
    scale(event.clientX - box.left, box.width, 600),
    scale(event.clientY - box.top, box.height, 220),
  ];
}

export function SignatureLines({ ink }: { ink: Ink }) {
  return ink.map((stroke, index) => (
    <polyline
      key={index}
      points={stroke.map((point) => point.join(',')).join(' ')}
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ));
}

function SignaturePad({
  ink,
  change,
  disabled,
}: {
  ink: Ink;
  change: (value: Ink) => void;
  disabled: boolean;
}) {
  const pointer = useRef<number | null>(null);
  const count = ink.reduce((total, line) => total + line.length, 0);
  const limit = count >= 2000 || ink.length >= 50;
  function begin(event: PadEvent) {
    if (disabled || limit || pointer.current !== null || event.button !== 0)
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = event.pointerId;
    change([...ink, [position(event)]]);
  }
  function move(event: PadEvent) {
    if (disabled || pointer.current !== event.pointerId || count >= 2000)
      return;
    const stroke = ink.at(-1);
    const last = stroke?.at(-1);
    if (!last || !stroke) return;
    const point = position(event);
    if (point[0] !== last[0] || point[1] !== last[1])
      change([...ink.slice(0, -1), [...stroke, point]]);
  }
  function end(event: PadEvent) {
    if (pointer.current === event.pointerId) pointer.current = null;
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>Assine com o dedo ou mouse</p>
        <EzButton
          type="button"
          size="small"
          variant="secondary"
          className="text-brand-700"
          disabled={disabled || ink.length === 0}
          onClick={() => {
            pointer.current = null;
            change([]);
          }}
          label="Limpar"
        />
      </div>
      <svg
        role="img"
        aria-label="Área de assinatura"
        viewBox="0 0 600 220"
        className="block w-full touch-none select-none rounded-control bg-surface text-gray-900 ring-1 ring-gray-400"
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <path
          d="M 28 175 H 572"
          stroke="currentColor"
          strokeOpacity=".25"
          strokeDasharray="6 6"
        />
        <SignatureLines ink={ink} />
      </svg>
      {limit && (
        <p role="status">
          Limite de traços atingido. Confira a assinatura ou limpe para
          recomeçar.
        </p>
      )}
    </div>
  );
}

interface Props {
  protocol: string;
  summary: string;
  busy: boolean;
  error: string;
  close: () => void;
  submit: (name: string, strokes: Ink) => void;
}

export function OnSiteSignature({
  protocol,
  summary,
  busy,
  error,
  close,
  submit,
}: Props) {
  const [name, setName] = useState('');
  const [ink, setInk] = useState<Ink>([]);
  const [accepted, setAccepted] = useState(false);
  const valid = ink.some(
    (line) => new Set(line.map((point) => point.join(','))).size >= 3,
  );
  return (
    <EzModal
      isOpen
      maxWidth="lg"
      preventOutsideClose
      title="Assinatura presencial"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="space-y-4 [overflow-wrap:anywhere]">
        <div className="rounded-control bg-gray-80 p-3">
          <p className="font-semibold">Chamado {protocol}</p>
          <p className="mt-1 whitespace-pre-wrap">{summary}</p>
        </div>
        <EzTextInput
          label="Nome de quem assina"
          value={name}
          required
          disabled={busy}
          maxLength={120}
          onChange={(event) => {
            setName(event.target.value);
            setAccepted(false);
          }}
        />
        <SignaturePad
          ink={ink}
          disabled={busy}
          change={(value) => {
            setInk(value);
            setAccepted(false);
          }}
        />
        <EzCheck
          label="Li o resumo e confirmo o atendimento descrito."
          checked={accepted}
          disabled={busy}
          onChange={(event) => setAccepted(event.target.checked)}
        />
        {error && <EzAlert variant="error">{error}</EzAlert>}
        <div className="flex flex-wrap justify-end gap-2">
          <EzButton
            variant="secondary"
            className="text-brand-700"
            label="Cancelar"
            disabled={busy}
            onClick={close}
          />
          <EzButton
            label="Confirmar assinatura"
            loading={busy}
            disabled={!accepted || name.trim().length < 2 || !valid}
            onClick={() => submit(name.trim(), ink)}
          />
        </div>
      </div>
    </EzModal>
  );
}
