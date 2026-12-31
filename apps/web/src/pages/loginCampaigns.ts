import atendimento from '../assets/atendimento.webp';
import agenda from '../assets/campanhas/agenda.webp';
import horas from '../assets/campanhas/horas.webp';
import prazos from '../assets/campanhas/prazos.webp';
import conversa from '../assets/campanhas/conversa.webp';
import kanban from '../assets/campanhas/kanban.webp';
import equipe from '../assets/campanhas/equipe.webp';
import relatorios from '../assets/campanhas/relatorios.webp';
import cliente from '../assets/campanhas/cliente.webp';
import seguranca from '../assets/campanhas/seguranca.webp';

export const loginCampaigns = [
  {
    photo: atendimento,
    title: 'Do chamado',
    highlight: 'à resolução.',
    detail:
      'Acompanhe prazos, registre horas e converse com a equipe em um só lugar.',
  },
  {
    photo: agenda,
    title: 'Seu dia',
    highlight: 'na agenda.',
    detail:
      'Veja os próximos compromissos e abra o chamado de cada atendimento.',
  },
  {
    photo: horas,
    title: 'Cada hora',
    highlight: 'conta.',
    detail:
      'Inicie o cronômetro no chamado e confira quanto tempo a equipe já dedicou a ele.',
  },
  {
    photo: prazos,
    title: 'Prazos',
    highlight: 'à vista.',
    detail: 'Veja quanto tempo resta para responder e resolver cada chamado.',
  },
  {
    photo: conversa,
    title: 'Conversa',
    highlight: 'com contexto.',
    detail:
      'Retome o atendimento com as mensagens e os anexos do chamado à mão.',
  },
  {
    photo: kanban,
    title: 'Sua fila',
    highlight: 'no Kanban.',
    detail: 'Organize os chamados por etapa e veja onde o trabalho parou.',
  },
  {
    photo: equipe,
    title: 'Quem cuida',
    highlight: 'de quê?',
    detail:
      'Encontre chamados sem responsável e distribua o atendimento entre a equipe.',
  },
  {
    photo: relatorios,
    title: 'Das horas',
    highlight: 'ao relatório.',
    detail:
      'Confira os apontamentos por cliente e exporte o resultado em PDF ou Excel.',
  },
  {
    photo: cliente,
    title: 'Seu pedido,',
    highlight: 'seu histórico.',
    detail:
      'Consulte as respostas da equipe e veja o prazo atualizado do seu chamado.',
  },
  {
    photo: seguranca,
    title: 'Um passo',
    highlight: 'a mais.',
    detail:
      'Ative a verificação em duas etapas para proteger o acesso à sua conta.',
  },
];
