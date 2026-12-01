// Bloco da configuração do MCP, fora da página porque a seção MCP o desenha e a busca lê o texto dele
// (issue 647, divisão da DocsPage sem mudar comportamento).
import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { EzButton } from '../ds';

export const MCP_CONFIG = `{
  "mcpServers": {
    "aponta": {
      "command": "node",
      "args": ["/caminho/para/aponta/dist/apps/mcp/main.js"],
      "env": {
        "APONTA_API_URL": "https://sua-instancia.aponta.com/api",
        "APONTA_API_TOKEN": "apta_xxxxxxxxxxxxxxxxxxxxxxxx"
      }
    }
  }
}`;

export function McpConfigBlock() {
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!feedback) return undefined;
    const timer = window.setTimeout(() => setFeedback(''), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(MCP_CONFIG);
      setFeedback('Copiado');
    } catch {
      setFeedback(
        'Não foi possível copiar. Selecione o texto e copie manualmente.',
      );
    }
  };

  return (
    <div className="space-y-2">
      <pre className="rounded-[8px] bg-gray-80 p-3 text-sm overflow-x-auto">
        {MCP_CONFIG}
      </pre>
      <div className="flex items-center gap-3">
        <EzButton
          variant="secondary"
          size="small"
          leftIcon={Copy}
          label="Copiar configuração"
          onClick={() => void handleCopy()}
        />
        <span
          role="status"
          aria-live="polite"
          className="text-sm text-gray-700"
        >
          {feedback}
        </span>
      </div>
    </div>
  );
}
