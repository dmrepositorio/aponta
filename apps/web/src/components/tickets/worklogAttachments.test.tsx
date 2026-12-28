import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { AttachmentLinks } from './AttachmentLinks';
import { createWorklogSubmit } from './createWorklogSubmit';
import { TicketWorklogFormAttachments } from './TicketWorklogFormAttachments';
import { uploadWorklogAttachments } from './uploadWorklogAttachments';

vi.mock('../../lib/api', () => ({ api: { post: vi.fn() } }));

const report = new File(['pdf'], 'laudo.pdf', { type: 'application/pdf' });
const program = new File(['exe'], 'setup.exe', { type: 'application/x-exe' });

describe('anexos do apontamento (issue 732)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('envia cada arquivo ao apontamento criado e avisa só o recusado', async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: {} })
      .mockRejectedValueOnce(
        new AxiosError('x', undefined, undefined, null, {
          status: 400,
          data: { message: 'Tipo de arquivo não permitido: application/x-exe' },
        } as AxiosResponse),
      );
    const queryClient = new QueryClient();
    const refresh = vi.spyOn(queryClient, 'invalidateQueries');

    const warnings = await uploadWorklogAttachments([report, program], {
      ticketId: 't-1',
      worklogId: 'wl-1',
      queryClient,
    });

    const [url, form] = vi.mocked(api.post).mock.calls[0];
    expect(url).toBe('/tickets/t-1/worklogs/wl-1/attachments');
    expect((form as FormData).get('file')).toBe(report);
    expect(warnings).toEqual([
      'O anexo "setup.exe" não foi enviado: tipo de arquivo não permitido.',
    ]);
    expect(refresh).toHaveBeenCalledWith({ queryKey: ['tickets', 't-1'] });
  });

  it('só envia depois de salvar o apontamento, e esvazia a escolha', async () => {
    const calls: string[] = [];
    const setAttachmentFiles = vi.fn();
    const setAttachmentWarnings = vi.fn();
    const setter = vi.fn();
    // Os demais setters do formulário não interessam aqui: qualquer nome vira a mesma função.
    const fields = new Proxy(
      {
        description: 'Visita técnica',
        contractId: 'c-1',
        valuationType: 'CONTRACT',
        bonusReason: '',
        manualValue: '',
        day: '2026-12-28',
        startTimeOfDay: '08:00',
        endTimeOfDay: '09:00',
        attendanceType: 'REMOTE',
        eligibleContracts: { refetch: async () => ({ data: [{ id: 'c-1' }] }) },
        attachmentFiles: [report],
        setAttachmentFiles,
      } as Record<string, unknown>,
      { get: (known, name: string) => known[name] ?? setter },
    );
    const submit = createWorklogSubmit({
      fields,
      setFormError: setter,
      setApprovalNotice: setter,
      setIsModalOpen: setter,
      setAttachmentWarnings,
      isAdmin: false,
      canViewValues: false,
      computedMinutes: 60,
      createMutation: {
        mutateAsync: async () => {
          calls.push('salvou');
          return { id: 'wl-1' };
        },
      },
      uploadAttachments: async (worklogId: string, files: File[]) => {
        calls.push(`anexou ${files[0].name} em ${worklogId}`);
        return ['aviso'];
      },
    } as never);

    await submit('NORMAL');

    expect(calls).toEqual(['salvou', 'anexou laudo.pdf em wl-1']);
    expect(setAttachmentWarnings).toHaveBeenLastCalledWith(['aviso']);
    expect(setAttachmentFiles).toHaveBeenCalledWith([]);
  });

  it('o campo aceita vários arquivos e permite retirar um', () => {
    function AttachmentField() {
      const [attachmentFiles, setAttachmentFiles] = useState<File[]>([]);
      return (
        <TicketWorklogFormAttachments
          attachmentFiles={attachmentFiles}
          setAttachmentFiles={setAttachmentFiles}
        />
      );
    }
    const { container } = render(<AttachmentField />);
    const picker = container.querySelector('input[type="file"]') as HTMLElement;
    fireEvent.change(picker, { target: { files: [report, program] } });
    expect(screen.getByText('laudo.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /remover/i })[1]);
    expect(screen.getByText('laudo.pdf')).toBeInTheDocument();
    expect(screen.queryByText('setup.exe')).not.toBeInTheDocument();
  });

  it('lista os anexos salvos com link, e nada quando não há', () => {
    const { rerender, container } = render(
      <AttachmentLinks
        attachments={[
          {
            id: 'a-1',
            originalName: 'laudo.pdf',
            mimeType: 'application/pdf',
            fileUrl: '/uploads/x.pdf',
          },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: 'laudo.pdf' })).toHaveAttribute(
      'href',
      '/uploads/x.pdf',
    );
    rerender(<AttachmentLinks />);
    expect(container).toBeEmptyDOMElement();
  });
});
