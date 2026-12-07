import { EzDialog } from '../ds';
import type { PendingConfirm } from './organizationsPageTypes';

interface OrganizationConfirmDialogProps {
  pendingConfirm: PendingConfirm | null;
  setPendingConfirm: (confirm: PendingConfirm | null) => void;
}

export function OrganizationConfirmDialog({
  pendingConfirm,
  setPendingConfirm,
}: OrganizationConfirmDialogProps) {
  return (
    <EzDialog
      open={pendingConfirm !== null}
      title={pendingConfirm?.title ?? ''}
      message={pendingConfirm?.message ?? ''}
      variant={pendingConfirm?.variant}
      onCancel={() => setPendingConfirm(null)}
      onConfirm={() => {
        const confirmed = pendingConfirm;
        setPendingConfirm(null);
        confirmed?.onConfirm();
      }}
    />
  );
}
