import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import axios from 'axios';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { EzAlert, EzButton, EzTextInput } from '../ds';
import { PasswordRules, PolicyErrors } from '../PasswordRules';
import { allRulesMet, policyMessages } from '../../lib/passwordRules';

// Mesmas regras do registro (passwordRules); o servidor continua sendo a autoridade.
const buildChangePasswordSchema = (email?: string) =>
  z
    .object({
      currentPassword: z.string().min(1, 'Senha atual é obrigatória'),
      newPassword: z.string().min(1, 'Nova senha é obrigatória'),
      confirmNewPassword: z.string(),
    })
    .superRefine(({ newPassword, confirmNewPassword }, ctx) => {
      if (newPassword && !allRulesMet(newPassword, { email })) {
        ctx.addIssue({
          code: 'custom',
          path: ['newPassword'],
          message: 'A senha não atende a todas as regras da lista.',
        });
      }
      if (confirmNewPassword !== newPassword) {
        ctx.addIssue({
          code: 'custom',
          path: ['confirmNewPassword'],
          message: 'As senhas não coincidem.',
        });
      }
    });
type ChangePasswordFormValues = z.infer<
  ReturnType<typeof buildChangePasswordSchema>
>;

export function SecurityTab() {
  const email = useAuthStore((state) => state.user?.email);
  const login = useAuthStore((state) => state.login);
  const [submitError, setSubmitError] = useState<ReactNode>(null);
  const [success, setSuccess] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(
      useMemo(() => buildChangePasswordSchema(email), [email]),
    ),
  });

  // Voltar a editar qualquer campo tira o aviso do envio anterior (só mudança do usuário, não o reset).
  useEffect(() => {
    const subscription = watch((_values, { type }) => {
      if (type !== 'change') return;
      setSubmitError(null);
      setSuccess(false);
    });
    return () => subscription.unsubscribe();
  }, [watch]);

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setSubmitError(null);
    setSuccess(false);

    try {
      const { confirmNewPassword: _confirmNewPassword, ...payload } = values;
      const { data: changePasswordResponse } = await api.post<{
        access_token?: string;
      }>('/auth/change-password', payload);
      // A troca derruba os outros tokens; a sessão atual guarda o novo.
      if (changePasswordResponse?.access_token) {
        login(changePasswordResponse.access_token);
      }
      setSuccess(true);
      reset();
    } catch (error) {
      const rules = policyMessages(error);
      if (rules) {
        setSubmitError(<PolicyErrors messages={rules} />);
      } else if (axios.isAxiosError(error) && error.response?.status === 401) {
        setSubmitError('Senha atual incorreta.');
      } else {
        setSubmitError('Algo deu errado. Tente novamente.');
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-lg border border-gray-200 bg-surface p-6"
    >
      <h2 className="text-lg font-semibold text-gray-900">Alterar senha</h2>

      <EzTextInput
        id="currentPassword"
        type="password"
        autoComplete="current-password"
        label="Senha atual"
        hasError={!!errors.currentPassword}
        message={errors.currentPassword?.message}
        {...register('currentPassword')}
      />

      <EzTextInput
        id="newPassword"
        type="password"
        autoComplete="new-password"
        label="Nova senha"
        hasError={!!errors.newPassword}
        message={errors.newPassword?.message}
        {...register('newPassword')}
      />
      <PasswordRules password={watch('newPassword') ?? ''} email={email} />

      <EzTextInput
        id="confirmNewPassword"
        type="password"
        autoComplete="new-password"
        label="Confirmar nova senha"
        hasError={!!errors.confirmNewPassword}
        message={errors.confirmNewPassword?.message}
        {...register('confirmNewPassword')}
      />

      {submitError && (
        <EzAlert variant="error" role="alert">
          {submitError}
        </EzAlert>
      )}
      {success && (
        <EzAlert variant="success" role="status">
          Senha atualizada com sucesso! Você saiu dos outros aparelhos.
        </EzAlert>
      )}

      <div className="flex justify-end">
        <EzButton
          type="submit"
          disabled={isSubmitting}
          loading={isSubmitting}
          label={isSubmitting ? 'Salvando…' : 'Trocar senha'}
          className="max-sm:w-full"
        />
      </div>
    </form>
  );
}
