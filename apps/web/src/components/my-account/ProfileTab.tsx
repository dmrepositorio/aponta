import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import axios from 'axios';
import { api } from '../../lib/api';
import { EFFECTIVE_PERMISSIONS_QUERY_KEY } from '../../hooks/usePermissions';
import { useAuthStore } from '../../stores/authStore';
import { EzAlert, EzButton, EzTextInput } from '../ds';

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.string().trim().email('E-mail inválido'),
});
type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfileTab() {
  const user = useAuthStore((state) => state.user);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'error' | 'ready'>(
    'loading',
  );
  const [attempt, setAttempt] = useState(0);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: '', email: user?.email ?? '' },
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

  useEffect(() => {
    let cancelled = false;
    setLoadState('loading');
    api
      .get<{ name: string; email: string }>('/auth/me')
      .then((response) => {
        if (!cancelled) {
          // keepDirtyValues: a slow response must not overwrite what the user
          // already typed (the PATCH would then save the old values).
          reset(
            { name: response.data.name, email: response.data.email },
            { keepDirtyValues: true },
          );
          setLoadState('ready');
        }
      })
      .catch(() => {
        // Sem os dados reais o e-mail do token pode estar obsoleto: avisa e
        // bloqueia o Salvar até uma nova tentativa funcionar.
        if (!cancelled) setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reset, attempt]);

  const queryClient = useQueryClient();
  const onSubmit = async (values: ProfileFormValues) => {
    setSubmitError(null);
    setSuccess(false);
    try {
      await api.patch('/auth/me', values);
      reset(values);
      setSuccess(true);
      // O menu do usuário mostra o nome que vem desta consulta (#896).
      void queryClient.invalidateQueries({
        queryKey: EFFECTIVE_PERMISSIONS_QUERY_KEY,
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setSubmitError('Esse e-mail já está em uso por outra conta.');
      } else {
        setSubmitError('Algo deu errado. Tente novamente.');
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-lg border border-gray-200 bg-white p-6"
    >
      {loadState === 'error' && (
        <EzAlert variant="error" role="alert">
          <div className="flex flex-wrap items-center gap-3">
            <span>Não foi possível carregar seus dados.</span>
            <EzButton
              type="button"
              size="small"
              variant="secondary"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Tentar novamente
            </EzButton>
          </div>
        </EzAlert>
      )}

      <EzTextInput
        id="name"
        label="Nome"
        hasError={!!errors.name}
        message={errors.name?.message}
        {...register('name')}
      />

      <EzTextInput
        id="email"
        type="email"
        label="E-mail"
        hasError={!!errors.email}
        message={errors.email?.message}
        {...register('email')}
      />

      {submitError && (
        <EzAlert variant="error" role="alert">
          {submitError}
        </EzAlert>
      )}
      {success && (
        <EzAlert variant="success" role="status">
          Dados atualizados com sucesso!
        </EzAlert>
      )}

      <div className="flex justify-end">
        <EzButton
          type="submit"
          disabled={isSubmitting || loadState !== 'ready' || !isDirty}
          disabledReason={
            loadState === 'ready'
              ? undefined
              : 'Aguarde os dados da conta carregarem.'
          }
          loading={isSubmitting}
          label={isSubmitting ? 'Salvando…' : 'Salvar'}
          className="max-sm:w-full"
        />
      </div>
    </form>
  );
}
