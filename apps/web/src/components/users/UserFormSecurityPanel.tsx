import { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useHasPermission } from '../../hooks/usePermissions';
import {
  UserListItem,
  apiErrorMessage,
  apiErrorStatus,
  useDisableUserTwoFactor,
  useSendUserLink,
  useSetUserActive,
} from '../../hooks/useUsers';
import { ActiveTag } from '../ActiveTag';
import { EzAlert, EzButton, EzDialog } from '../ds';

// Aba Segurança do UserForm, em arquivo próprio para o formulário caber em menos de 500 linhas
// (#639). O estado dela é só dela: a aba é montada ao abrir e desmontada ao sair, como antes.

export const USER_LINKS_FLAG = 'convite-e-redefinicao-usuario';

/** Aba Segurança: situação (ativar e inativar, com confirmação) e convite ou redefinição de senha. */
export function UserFormSecurityPanel({ user }: { user: UserListItem }) {
  const linksOn = useFeatureFlag(USER_LINKS_FLAG);
  const canSend = useHasPermission('SEND_USER_INVITES_AND_RESETS');
  const canToggle = useHasPermission('ACTIVATE_DEACTIVATE_USERS');
  const canDisableTwoFactor = useHasPermission('DISABLE_USER_TWO_FACTOR');
  const disableTwoFactor = useDisableUserTwoFactor(user.id);
  const [confirmingTwoFactor, setConfirmingTwoFactor] = useState(false);
  const [twoFactorResult, setTwoFactorResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const setActive = useSetUserActive();
  // O servidor já recusa inativar a si mesmo (409); aqui é só prevenção de UX.
  const isSelf = useAuthStore((state) => state.user?.sub === user.id);
  const selfBlocked = user.active && isSelf;
  const kind = user.pending ? 'invite' : 'password-reset';
  const send = useSendUserLink(user.id, kind);
  const [confirming, setConfirming] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [linkResult, setLinkResult] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const toggle = () => {
    setConfirming(false);
    setActiveError(null);
    setActive.mutate(
      { id: user.id, active: !user.active },
      { onError: (error) => setActiveError(apiErrorMessage(error)) },
    );
  };

  const sendLink = () => {
    setLinkResult(null);
    send.mutate(undefined, {
      onSuccess: () => {
        setSent(true);
        setLinkResult({
          ok: true,
          text: user.pending
            ? 'Convite enviado.'
            : 'Redefinição de senha enviada.',
        });
      },
      onError: (error) =>
        setLinkResult({
          ok: false,
          text:
            apiErrorStatus(error) === 502
              ? 'Não foi possível enviar o e-mail. Tente novamente.'
              : apiErrorMessage(error),
        }),
    });
  };

  const removeTwoFactor = () => {
    setConfirmingTwoFactor(false);
    setTwoFactorResult(null);
    disableTwoFactor.mutate(undefined, {
      onSuccess: () =>
        setTwoFactorResult({ ok: true, text: 'Segundo fator desativado.' }),
      onError: (error) =>
        setTwoFactorResult({ ok: false, text: apiErrorMessage(error) }),
    });
  };

  const blocked = !linksOn
    ? 'O envio de convites e de redefinições de senha ainda não foi ativado neste ambiente.'
    : !canSend
      ? 'Você não tem permissão para enviar convites nem redefinições de senha.'
      : null;
  const verb = user.active ? 'Inativar' : 'Ativar';

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h3 className="text-[14px] font-semibold text-gray-900">Situação</h3>
        <div className="flex flex-wrap items-center gap-3">
          <ActiveTag active={user.active} pending={user.pending} />
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            label={verb}
            disabled={!canToggle || selfBlocked || setActive.isPending}
            disabledReason={
              !canToggle
                ? 'Requer permissão para ativar e inativar usuários.'
                : selfBlocked
                  ? 'Você não pode inativar a si mesmo.'
                  : undefined
            }
            onClick={() => setConfirming(true)}
          />
        </div>
        {activeError && <EzAlert variant="error">{activeError}</EzAlert>}
      </section>

      {(user.pending || user.active) && (
        <section className="space-y-2">
          <h3 className="text-[14px] font-semibold text-gray-900">
            {user.pending ? 'Convite' : 'Redefinição de senha'}
          </h3>
          <p className="text-sm text-gray-700">
            {user.pending
              ? 'O usuário ainda não definiu a senha. O convite é um link de uso único, válido por 72 horas; reenviar anula o anterior.'
              : 'Envia ao usuário um link para criar uma nova senha, válido por 24 horas. A senha atual vale até o link ser usado.'}
          </p>
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            label={
              user.pending
                ? sent
                  ? 'Reenviar convite'
                  : 'Enviar convite'
                : 'Redefinir senha'
            }
            disabled={!!blocked || send.isPending}
            aria-describedby={blocked ? 'user-link-blocked' : undefined}
            onClick={sendLink}
          />
          {blocked && (
            <p id="user-link-blocked" className="text-xs text-gray-700">
              {blocked}
            </p>
          )}
          <div aria-live="polite">
            {linkResult &&
              (linkResult.ok ? (
                <p className="text-sm font-medium text-green-800">
                  {linkResult.text}
                </p>
              ) : (
                <EzAlert variant="error">{linkResult.text}</EzAlert>
              ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-[14px] font-semibold text-gray-900">
          Segundo fator
        </h3>
        <p className="text-sm text-gray-700">
          {user.twoFactorEnabled
            ? 'Ativado. O usuário informa um código do aplicativo autenticador a cada entrada.'
            : 'Desativado. O usuário entra só com a senha.'}
        </p>
        {user.twoFactorEnabled && canDisableTwoFactor && (
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            label="Desativar segundo fator"
            disabled={disableTwoFactor.isPending}
            onClick={() => setConfirmingTwoFactor(true)}
          />
        )}
        <div aria-live="polite">
          {twoFactorResult &&
            (twoFactorResult.ok ? (
              <p className="text-sm font-medium text-green-800">
                {twoFactorResult.text}
              </p>
            ) : (
              <EzAlert variant="error">{twoFactorResult.text}</EzAlert>
            ))}
        </div>
      </section>

      <EzDialog
        open={confirmingTwoFactor}
        variant="warning"
        title="Desativar o segundo fator?"
        message="Use quando o usuário perdeu o aplicativo e os códigos de recuperação. Ele passa a entrar só com a senha, e a ação fica registrada."
        onCancel={() => setConfirmingTwoFactor(false)}
        onConfirm={removeTwoFactor}
      />

      <EzDialog
        open={confirming}
        variant={user.active ? 'warning' : 'info'}
        title={`${verb} usuário?`}
        message={
          user.active
            ? 'O usuário perde o acesso ao Aponta na hora.'
            : 'O usuário volta a poder acessar o Aponta.'
        }
        onCancel={() => setConfirming(false)}
        onConfirm={toggle}
      />
    </div>
  );
}
