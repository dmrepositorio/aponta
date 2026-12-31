type BrandPlacement = 'login' | 'sidebar' | 'collapsed';

export function ApontaBrand({ placement }: { placement: BrandPlacement }) {
  const compact = placement === 'collapsed';
  const login = placement === 'login';
  const size = login ? 52 : 30;

  return (
    <div
      className={
        login
          ? 'flex items-center justify-center gap-3 text-[30px]'
          : 'flex items-center gap-2.5 text-xl py-1'
      }
    >
      <img
        src="/aponta-verde.png"
        alt={compact ? 'Aponta' : ''}
        width={size}
        height={size}
      />
      {!compact && (
        <span className="font-bold tracking-tight text-gray-900">Aponta</span>
      )}
    </div>
  );
}
