import { z } from 'zod';

export const clientAcronym = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9]{0,32}$/, 'Use até 32 letras sem acento ou números.')
  .toLowerCase();

const DUE_DAY_RANGE_MESSAGE = 'Dia de vencimento deve ser entre 1 e 31';

export const orgFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome é obrigatório'),
    acronym: clientAcronym.optional(),
    legalName: z.string().trim().optional(),
    documentType: z.enum(['CNPJ', 'CPF']).optional(),
    cnpj: z.string().trim().optional(),
    cpf: z.string().trim().optional(),
    municipalRegistration: z.string().trim().optional(),
    stateRegistration: z.string().trim().optional(),
    workFolder: z.string().trim().optional(),
    notes: z.string().trim().optional(),
    visibleToClients: z.boolean().optional(),
    quarterlyBilling: z.boolean().optional(),
    billingEmails: z.string().trim().optional(),
    billingDueDay: z
      .string()
      .refine(
        (val) =>
          !val ||
          (!isNaN(Number(val)) &&
            Number.isInteger(Number(val)) &&
            Number(val) >= 1 &&
            Number(val) <= 31),
        { message: DUE_DAY_RANGE_MESSAGE },
      )
      .optional(),
    billingMethod: z.string().optional(),
    billingNotes: z.string().trim().optional(),
  })
  .superRefine((values, ctx) => {
    // DMTE-559: CNPJ obrigatório no cadastro de empresa (PF informa CPF).
    if (values.documentType === 'CPF') return;
    const digits = (values.cnpj ?? '').replace(/\D/g, '');
    if (digits.length === 14) return;
    ctx.addIssue({
      code: 'custom',
      path: ['cnpj'],
      message: digits ? 'CNPJ deve ter 14 dígitos' : 'CNPJ é obrigatório',
    });
  });

export type OrgFormValues = z.infer<typeof orgFormSchema>;

/** Mesmo intervalo do cadastro, para a aba Faturamento, que não usa este formulário (#920). */
export function dueDayRangeError(
  dueDay: number | string | undefined,
): string | undefined {
  if (dueDay === undefined || dueDay === '') return undefined;
  const day = Number(dueDay);
  return Number.isInteger(day) && day >= 1 && day <= 31
    ? undefined
    : DUE_DAY_RANGE_MESSAGE;
}

export const addressFormSchema = z.object({
  zipCode: z.string().trim().optional(),
  street: z.string().trim().optional(),
  neighborhood: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  complement: z.string().trim().optional(),
});

export type AddressFormValues = z.infer<typeof addressFormSchema>;

export const contactFormSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  type: z.string().trim().optional(),
});

export type ContactFormValues = z.infer<typeof contactFormSchema>;

export const agentGroupFormSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
});

export type AgentGroupFormValues = z.infer<typeof agentGroupFormSchema>;
