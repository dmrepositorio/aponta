// Conteúdo das seções da Central de Documentação, fora da página porque é texto fixo e ocupava mais de
// 300 linhas; a página e a busca leem esta lista (issue 647, divisão da DocsPage sem mudar comportamento).
import { Link } from 'react-router-dom';
import {
  Compass,
  HelpCircle,
  KeyRound,
  Bot,
  Ticket,
  Lock,
  Briefcase,
  BarChart,
  BookMarked,
} from 'lucide-react';
import type { DocSection } from './docsPageTypes';
import { DocLink } from './DocsPageDocLink';
import { McpConfigBlock } from './DocsPageMcpConfigBlock';

export const SECTIONS: DocSection[] = [
  {
    id: 'conceitos',
    title: 'Visão geral do Aponta',
    navLabel: 'Visão geral do Aponta',
    icon: <Compass className="h-6 w-6" />,
    body: () => (
      <>
        <p>
          O <strong>Aponta</strong> é uma plataforma de Service Desk (gestão de
          tickets de atendimento) multitenant, pensada para organizar o fluxo
          entre clientes, agentes e administradores com total isolamento de
          dados por empresa (<em>Organização</em>).
        </p>
        <p>
          <strong>Papéis (Roles):</strong>
        </p>
        <ul className="list-disc pl-6">
          <li>
            <strong>ADMIN</strong> — acesso global ao sistema.
          </li>
          <li>
            <strong>AGENT_MASTER</strong> — vê todos os tickets das Mesas de
            Serviço em que atua.
          </li>
          <li>
            <strong>AGENT</strong> — atende tickets das Mesas de Serviço às
            quais está vinculado.
          </li>
          <li>
            <strong>CLIENT_MASTER</strong> — vê todos os tickets da sua
            Organização (empresa).
          </li>
          <li>
            <strong>CLIENT</strong> — vê apenas os próprios chamados abertos.
          </li>
        </ul>
        <p>
          <strong>Ticket:</strong> unidade de atendimento (chamado), com
          protocolo único, prioridade, SLA de resposta/resolução e histórico de
          status.
        </p>
        <p>
          <strong>Mesa de Serviço (ServiceDesk):</strong> fila/departamento para
          onde um ticket é direcionado (ex: TI, Financeiro). Agentes são
          vinculados a uma ou mais Mesas.
        </p>
      </>
    ),
  },
  {
    id: 'tickets',
    title: 'Tickets & Kanban',
    navLabel: 'Tickets & Kanban',
    icon: <Ticket className="h-6 w-6" />,
    body: () => (
      <>
        <p>
          A <strong>Caixa de Entrada</strong> (página inicial para
          Agentes/Admin) exibe os tickets em um quadro Kanban por status
          (Aberto, Em Andamento, Pausado, Resolvido, Fechado). Arraste um card
          entre colunas para mudar seu status, ou use o seletor de status na
          tela de detalhe do ticket.
        </p>
        <p>
          Clientes veem a mesma lista filtrada para{' '}
          <strong>apenas os seus próprios chamados</strong>, na página{' '}
          <Link to="/" className="text-brand-600 underline">
            Meus Chamados
          </Link>
          , e podem abrir um novo chamado em{' '}
          <Link to="/tickets/new" className="text-brand-600 underline">
            Abrir Chamado
          </Link>
          .
        </p>
        <p>
          Cada ticket acompanha prazos de SLA (resposta e resolução) calculados
          a partir da Mesa de Serviço, com pausas automáticas quando o ticket
          aguarda retorno do cliente.
        </p>
      </>
    ),
  },
  {
    id: 'relatorios',
    title: 'Relatórios',
    navLabel: 'Relatórios',
    icon: <BarChart className="h-6 w-6" />,
    body: () => (
      <>
        <p>
          A aba{' '}
          <Link to="/reports" className="text-brand-600 underline">
            Relatórios
          </Link>{' '}
          reúne duas visões, separadas por abas:
        </p>
        <ul className="list-disc pl-6">
          <li>
            <strong>Carga de Trabalho</strong> — minutos apontados (Worklogs)
            por agente. Um Agente comum só vê os próprios apontamentos; Admin e
            Agent Master veem a equipe inteira.
          </li>
          <li>
            <strong>Faturamento</strong> — horas faturáveis/não-faturáveis
            agregadas por organização. Visível apenas para{' '}
            <strong>ADMIN</strong> e <strong>CLIENT_MASTER</strong> — a API
            bloqueia a consulta para os demais papéis antes mesmo de tocar no
            banco de dados.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'cofre',
    title: 'Cofre de Senhas',
    navLabel: 'Cofre de Senhas',
    icon: <Lock className="h-6 w-6" />,
    body: () => (
      <p>
        O{' '}
        <Link to="/vault" className="text-brand-600 underline">
          Cofre de Senhas
        </Link>{' '}
        guarda credenciais de acesso a sistemas de clientes (usuário/senha, URL,
        notas), restrito a papéis internos (<strong>ADMIN</strong>,{' '}
        <strong>AGENT_MASTER</strong>, <strong>AGENT</strong>). Clientes{' '}
        <strong>nunca</strong> têm acesso a este módulo — a API retorna 403
        mesmo que a URL seja acessada diretamente. Apenas <strong>ADMIN</strong>{' '}
        pode criar, editar ou excluir credenciais.
      </p>
    ),
  },
  {
    id: 'contratos',
    title: 'Contratos',
    navLabel: 'Contratos',
    icon: <Briefcase className="h-6 w-6" />,
    body: () => (
      <p>
        A tela de{' '}
        <Link to="/contracts" className="text-brand-600 underline">
          Contratos
        </Link>{' '}
        lista os contratos de cobertura/SLA vinculados a cada Organização.
        Campos financeiros (valor mensal, valor de última aditivo, data de
        reajuste) só são retornados pela API para <strong>ADMIN</strong> e{' '}
        <strong>CLIENT_MASTER</strong> — para Agentes e Agent Masters o próprio
        backend zera esses campos antes da resposta, nunca dependendo apenas da
        interface para escondê-los.
      </p>
    ),
  },
  {
    id: 'conhecimento',
    title: 'Base de Conhecimento',
    navLabel: 'Base de Conhecimento',
    icon: <BookMarked className="h-6 w-6" />,
    body: () => (
      <>
        <p>
          A{' '}
          <Link to="/knowledge" className="text-brand-600 underline">
            Base de Conhecimento
          </Link>{' '}
          funciona como uma Wiki/FAQ interna. Artigos podem ser marcados como{' '}
          <strong>públicos</strong> (visíveis a Clientes) ou{' '}
          <strong>internos</strong> (somente equipe).
        </p>
        <ul className="list-disc pl-6">
          <li>
            <strong>ADMIN</strong> — cria, edita e exclui qualquer artigo.
          </li>
          <li>
            <strong>AGENT / AGENT_MASTER</strong> — criam e editam, mas não
            podem excluir (evita perda de histórico).
          </li>
          <li>
            <strong>CLIENT / CLIENT_MASTER</strong> — veem apenas artigos
            marcados como públicos.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'faq',
    title: 'Dúvidas Frequentes',
    navLabel: 'Dúvidas Frequentes',
    icon: <HelpCircle className="h-6 w-6" />,
    body: (go) => (
      <div className="space-y-4">
        <div>
          <p className="font-semibold">Como abro um novo chamado?</p>
          <p>
            Clique em <strong>Abrir Chamado</strong> /{' '}
            <strong>Novo Chamado</strong> no menu lateral, escolha a Mesa de
            Serviço de destino, descreva o problema e envie.
          </p>
        </div>
        <div>
          <p className="font-semibold">
            Por que não vejo o módulo de Contratos ou Cofre de Senhas?
          </p>
          <p>
            Esses módulos são restritos por papel (role). Clientes não têm
            acesso ao Cofre de Senhas; apenas Admin e Client Master veem valores
            financeiros de Contratos.
          </p>
        </div>
        <div>
          <p className="font-semibold">
            Como gero um token para integrar com outro sistema ou IA?
          </p>
          <p>
            Veja a seção{' '}
            <DocLink to="api" go={go}>
              API &amp; Tokens de Acesso
            </DocLink>{' '}
            abaixo.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 'api',
    title: 'API & Tokens de Acesso',
    navLabel: 'API & Tokens de Acesso',
    icon: <KeyRound className="h-6 w-6" />,
    body: () => (
      <>
        <p>
          O Aponta expõe uma API REST completa (action-driven, documentada via
          Swagger/OpenAPI) que cobre todos os módulos do sistema. Para
          autenticar uma integração externa (automação, script, ou um assistente
          de IA via MCP), gere um <strong>Token de API pessoal</strong>:
        </p>
        <ol className="list-decimal pl-6 space-y-1">
          <li>
            Acesse{' '}
            <Link to="/my-account" className="text-brand-600 underline">
              Configurações &gt; Minha Conta
            </Link>
            .
          </li>
          <li>
            Clique na aba <strong>Tokens de API</strong>.
          </li>
          <li>
            Dê um nome claro ao token (ex: &quot;Integração n8n&quot;, &quot;MCP
            Claude Desktop&quot;).
          </li>
          <li>
            Clique em <strong>Gerar Novo Token</strong>.
          </li>
          <li>
            O valor completo do token é exibido <strong>uma única vez</strong>.
            Copie e guarde em local seguro — o Aponta não armazena o texto puro
            e não pode exibi-lo novamente.
          </li>
        </ol>
        <p>
          <strong>Importante sobre permissões:</strong> o token herda
          automaticamente o mesmo Role e Organização do usuário que o gerou. Um{' '}
          <strong>Client Master</strong> que gera um token só consegue acessar,
          via API, os mesmos dados que já vê na interface — nunca dados de outra
          empresa.
        </p>
        <p>
          Para revogar um token comprometido ou não utilizado, volte à mesma aba
          e clique em <strong>Revogar</strong> ao lado do token na lista.
        </p>
      </>
    ),
  },
  {
    id: 'mcp',
    title: 'MCP — Conectando Assistentes de IA',
    navLabel: 'MCP (Assistentes de IA)',
    icon: <Bot className="h-6 w-6" />,
    body: (go) => (
      <>
        <p>
          O Aponta possui um servidor{' '}
          <strong>MCP (Model Context Protocol)</strong> standalone, que permite
          que assistentes de IA (Claude Desktop, e outros clientes compatíveis)
          consultem e operem o sistema diretamente, usando linguagem natural.
        </p>
        <p>
          <strong>Passo 1 — Gerar o token:</strong> siga o passo a passo da
          seção{' '}
          <DocLink to="api" go={go}>
            API &amp; Tokens de Acesso
          </DocLink>{' '}
          acima.
        </p>
        <p>
          <strong>Passo 2 — Configurar o cliente MCP</strong> (exemplo Claude
          Desktop):
        </p>
        <McpConfigBlock />
        <p>
          <strong>Ferramentas (tools) disponíveis para a IA:</strong>
        </p>
        <ul className="list-disc pl-6">
          <li>
            <strong>Tickets</strong> — listar, buscar, criar, mudar status,
            atribuir a um agente.
          </li>
          <li>
            <strong>Relatórios</strong> — carga de trabalho por agente,
            faturamento por organização.
          </li>
          <li>
            <strong>Cofre de Senhas</strong> — listar e criar credenciais.
          </li>
          <li>
            <strong>Contratos</strong> — listar contratos (valores financeiros
            respeitam o mesmo RBAC do token).
          </li>
          <li>
            <strong>Base de Conhecimento</strong> — listar e criar artigos.
          </li>
        </ul>
        <p>
          Todas as regras de visibilidade (Role/Organização) são aplicadas pelo
          mesmo motor de segurança usado pela interface web — a IA nunca acessa
          mais dados do que o usuário que gerou o token teria acesso.
        </p>
        <p className="text-sm text-gray-700">
          Problemas comuns: se a IA relatar &quot;acesso negado&quot; ao tentar
          uma ação administrativa (ex: criar credencial no Cofre), confirme que
          o token foi gerado por um usuário com o papel (Role) necessário.
        </p>
      </>
    ),
  },
];
