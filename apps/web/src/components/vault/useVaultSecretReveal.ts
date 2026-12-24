// Revelar, copiar e esconder usuário e senha do cofre, com os timers e o aviso para leitor de tela
// (issue 664). Saiu da página e é chamado logo depois das consultas: os dois efeitos ficam na
// mesma ordem de antes entre os hooks da página.
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { useRevealCredential } from '../../hooks/useVault';
import {
  FEEDBACK_TTL_MS,
  REVEAL_TTL_MS,
  SECRET_FIELDS,
  type Feedback,
  type SecretField,
} from './vaultPageCommon';

type RevealAction = ReturnType<typeof useRevealCredential>['mutateAsync'];
interface SecretRequest {
  mutateAsync: (
    request: Parameters<RevealAction>[0],
  ) => ReturnType<RevealAction>;
  reset: () => void;
}

export type VaultSecretReveal = ReturnType<typeof useVaultSecretReveal>;

export function useVaultSecretReveal({
  searchTimer,
  writeClipboard = (value: string) => navigator.clipboard.writeText(value),
  revealMutation,
}: {
  writeClipboard?: (value: string) => Promise<void>;
  searchTimer: RefObject<ReturnType<typeof setTimeout> | undefined>;
  revealMutation: SecretRequest;
}) {
  // Keyed by `<credentialId>:<field>`; each revealed value hides itself after REVEAL_TTL_MS.
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  // Screen-reader-only announcement of reveal/hide; it never carries the secret value.
  const [announcement, setAnnouncement] = useState('');
  // When each revealed field hides itself, to show the time left; `now` ticks once a second while any is shown.
  const [expiresAt, setExpiresAt] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  // Key of the copy button just used, for the "Copiado" confirmation beside it.
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const revealTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const announceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  // Ao mudar o contexto, respostas anteriores não podem revelar nem copiar valores.
  const generation = useRef(0);

  useEffect(() => {
    const timers = revealTimers.current;
    return () => {
      generation.current += 1;
      timers.forEach(clearTimeout);
      clearTimeout(feedbackTimer.current);
      clearTimeout(announceTimer.current);
      clearTimeout(copiedTimer.current);
      clearTimeout(searchTimer.current);
    };
  }, []);

  const anyRevealed = Object.keys(revealed).length > 0;
  useEffect(() => {
    if (!anyRevealed) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [anyRevealed]);

  const showFeedback = (next: Feedback | null) => {
    clearTimeout(feedbackTimer.current);
    clearTimeout(copiedTimer.current);
    setCopiedKey(null);
    setFeedback(next);
    if (next?.kind === 'success')
      feedbackTimer.current = setTimeout(
        () => setFeedback(null),
        FEEDBACK_TTL_MS,
      );
  };

  const markCopied = (key: string) => {
    clearTimeout(copiedTimer.current);
    setCopiedKey(key);
    copiedTimer.current = setTimeout(() => setCopiedKey(null), 2000);
  };

  const hideField = (key: string) => {
    clearTimeout(revealTimers.current.get(key));
    revealTimers.current.delete(key);
    setRevealed((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setExpiresAt((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    clearTimeout(announceTimer.current);
    setAnnouncement(
      SECRET_FIELDS[key.endsWith(':username') ? 'username' : 'password'].hidden,
    );
    announceTimer.current = setTimeout(
      () => setAnnouncement(''),
      FEEDBACK_TTL_MS,
    );
  };

  const hideAllFields = () => {
    generation.current += 1;
    clearTimeout(copiedTimer.current);
    setCopiedKey(null);
    setFeedback((previous) => (previous?.kind === 'success' ? null : previous));
    revealTimers.current.forEach(clearTimeout);
    revealTimers.current.clear();
    setRevealed({});
    setExpiresAt({});
    clearTimeout(announceTimer.current);
    setAnnouncement('');
  };

  const { handleCopy, handleCopyUrl, handleToggleReveal } = vaultSecretHandlers(
    {
      revealMutation,
      revealed,
      generation,
      showFeedback,
      markCopied,
      writeClipboard,
      hideField,
      setPending,
      setRevealed,
      setExpiresAt,
      setNow,
      announceTimer,
      setAnnouncement,
      revealTimers,
    },
  );

  return {
    revealed,
    pending,
    feedback,
    announcement,
    expiresAt,
    now,
    copiedKey,
    showFeedback,
    hideAllFields,
    handleCopy,
    handleCopyUrl,
    handleToggleReveal,
  };
}

// Os tratadores de copiar e revelar não chamam hooks; ficam fora do hook só para ele caber numa
// leitura. São recriados a cada render, como eram dentro da página.
function vaultSecretHandlers({
  revealMutation,
  revealed,
  generation,
  showFeedback,
  markCopied,
  writeClipboard,
  hideField,
  setPending,
  setRevealed,
  setExpiresAt,
  setNow,
  announceTimer,
  setAnnouncement,
  revealTimers,
}: {
  revealMutation: SecretRequest;
  revealed: Record<string, string>;
  generation: RefObject<number>;
  showFeedback: (next: Feedback | null) => void;
  markCopied: (key: string) => void;
  writeClipboard: (value: string) => Promise<void>;
  hideField: (key: string) => void;
  setPending: Dispatch<SetStateAction<string[]>>;
  setRevealed: Dispatch<SetStateAction<Record<string, string>>>;
  setExpiresAt: Dispatch<SetStateAction<Record<string, number>>>;
  setNow: Dispatch<SetStateAction<number>>;
  announceTimer: RefObject<ReturnType<typeof setTimeout> | undefined>;
  setAnnouncement: Dispatch<SetStateAction<string>>;
  revealTimers: RefObject<Map<string, ReturnType<typeof setTimeout>>>;
}) {
  const handleCopy = async (credentialId: string, field: SecretField) => {
    const startedAt = generation.current;
    showFeedback(null);
    try {
      const value = await revealMutation.mutateAsync({
        id: credentialId,
        field,
        intent: 'copy',
      });
      revealMutation.reset();
      if (startedAt !== generation.current) return;
      if (!value) throw new Error('empty value');
      await writeClipboard(value);
      if (startedAt !== generation.current) return;
      showFeedback({ kind: 'success', text: SECRET_FIELDS[field].copied });
      markCopied(`${credentialId}:${field}`);
    } catch {
      if (startedAt !== generation.current) return;
      showFeedback({ kind: 'error', text: SECRET_FIELDS[field].copyError });
    }
  };

  const handleCopyUrl = async (credentialId: string, url: string) => {
    const startedAt = generation.current;
    showFeedback(null);
    try {
      await writeClipboard(url);
      if (startedAt !== generation.current) return;
      showFeedback({ kind: 'success', text: 'URL copiada' });
      markCopied(`${credentialId}:url`);
    } catch {
      if (startedAt !== generation.current) return;
      showFeedback({ kind: 'error', text: 'Não foi possível copiar a URL.' });
    }
  };

  const handleToggleReveal = async (
    credentialId: string,
    field: SecretField,
  ) => {
    const key = `${credentialId}:${field}`;
    if (key in revealed) {
      hideField(key);
      return;
    }

    showFeedback(null);
    const startedAt = generation.current;
    setPending((prev) => [...prev, key]);
    try {
      const value = await revealMutation.mutateAsync({
        id: credentialId,
        field,
        intent: 'reveal',
      });
      revealMutation.reset();
      if (startedAt !== generation.current) return;
      if (!value) throw new Error('empty value');
      const revealedAt = Date.now();
      setRevealed((prev) => ({ ...prev, [key]: value }));
      setExpiresAt((prev) => ({ ...prev, [key]: revealedAt + REVEAL_TTL_MS }));
      setNow(revealedAt);
      clearTimeout(announceTimer.current);
      setAnnouncement(SECRET_FIELDS[field].revealed);
      revealTimers.current.set(
        key,
        setTimeout(() => hideField(key), REVEAL_TTL_MS),
      );
    } catch {
      if (startedAt === generation.current)
        showFeedback({ kind: 'error', text: SECRET_FIELDS[field].revealError });
    } finally {
      setPending((prev) => prev.filter((pendingKey) => pendingKey !== key));
    }
  };

  return { handleCopy, handleCopyUrl, handleToggleReveal };
}
