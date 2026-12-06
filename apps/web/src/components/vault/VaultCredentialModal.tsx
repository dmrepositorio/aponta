// Modal de criar e editar senha do cofre (issue 664; era o `CredentialModal` da página). O campo
// Senha com "Gerar senha" virou um componente no mesmo arquivo.
import { useState, type FormEvent } from 'react';
import { Dices } from 'lucide-react';
import type {
  CredentialInput,
  VaultCredential,
  VaultFolder,
} from '../../hooks/useVault';
import { generatePassword } from '../../lib/generatePassword';
import { EzAlert, EzButton, EzModal, EzSelect, EzTextInput } from '../ds';
import { ROOT_FOLDER_ID } from './vaultPageCommon';
import { VaultModalFooter } from './VaultModalFooter';

const KEEP_HINT = 'Deixe em branco para não alterar.';
const GENERATED_HINT =
  'Senha gerada. Use "Mostrar senha" para conferir antes de salvar.';

export function VaultCredentialModal({
  credential,
  folders,
  defaultFolderId,
  saving,
  error,
  onSave,
  onClose,
}: {
  credential?: VaultCredential;
  folders: VaultFolder[];
  defaultFolderId: string;
  saving: boolean;
  error: string | null;
  onSave: (dto: Partial<CredentialInput>) => void;
  onClose: () => void;
}) {
  const isEdit = Boolean(credential);
  const [name, setName] = useState(credential?.name ?? '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [generated, setGenerated] = useState(false);
  const [url, setUrl] = useState(credential?.url ?? '');
  const [description, setDescription] = useState(credential?.description ?? '');
  const initialFolderId = credential
    ? (credential.folderId ?? ROOT_FOLDER_ID)
    : defaultFolderId;
  const [folderId, setFolderId] = useState(initialFolderId);
  const title = isEdit ? 'Editar senha' : 'Nova senha';
  const dirty =
    name !== (credential?.name ?? '') ||
    username !== '' ||
    password !== '' ||
    url !== (credential?.url ?? '') ||
    description !== (credential?.description ?? '') ||
    folderId !== initialFolderId;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving || !name.trim()) return;
    if (!isEdit && !password.trim()) return;

    const dto: Partial<CredentialInput> = {
      name: name.trim(),
      url: url.trim() || undefined,
      description: description.trim() || undefined,
      folderId: folderId === ROOT_FOLDER_ID ? undefined : folderId,
    };
    if (username.trim()) dto.username = username.trim();
    if (password.trim()) dto.password = password.trim();
    onSave(dto);
  };

  return (
    <EzModal
      isOpen
      onClose={onClose}
      title={title}
      aria-label={title}
      maxWidth="md"
      trapFocus
      preventOutsideClose
      dirty={dirty}
      footer={
        <VaultModalFooter
          formId="vault-credential-form"
          saving={saving}
          onClose={onClose}
        />
      }
    >
      <form
        id="vault-credential-form"
        onSubmit={handleSubmit}
        className="flex flex-col gap-4"
      >
        {error && <EzAlert variant="error">{error}</EzAlert>}
        <EzTextInput
          label="Nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          required
        />
        <EzTextInput
          id="vault-credential-username"
          label="Usuário"
          message={isEdit ? KEEP_HINT : undefined}
          aria-describedby={
            isEdit ? 'vault-credential-username-message' : undefined
          }
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <VaultCredentialPasswordField
          isEdit={isEdit}
          generated={generated}
          setGenerated={setGenerated}
          password={password}
          setPassword={setPassword}
        />
        <EzTextInput
          label="URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <EzTextInput
          label="Notas"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <EzSelect
          label="Pasta"
          value={folderId}
          onChange={(e) => setFolderId(e.target.value)}
        >
          <option value={ROOT_FOLDER_ID}>Raiz do cofre</option>
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </EzSelect>
      </form>
    </EzModal>
  );
}

function VaultCredentialPasswordField({
  isEdit,
  generated,
  setGenerated,
  password,
  setPassword,
}: {
  isEdit: boolean;
  generated: boolean;
  setGenerated: (value: boolean) => void;
  password: string;
  setPassword: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <EzTextInput
        id="vault-credential-password"
        label="Senha"
        type="password"
        message={generated ? GENERATED_HINT : isEdit ? KEEP_HINT : undefined}
        aria-describedby={
          generated || isEdit ? 'vault-credential-password-message' : undefined
        }
        value={password}
        onChange={(e) => {
          setGenerated(false);
          setPassword(e.target.value);
        }}
        required={!isEdit}
      />
      <div>
        <EzButton
          type="button"
          variant="secondary"
          size="small"
          leftIcon={Dices}
          label="Gerar senha"
          onClick={() => {
            setPassword(generatePassword());
            setGenerated(true);
          }}
        />
      </div>
    </div>
  );
}
