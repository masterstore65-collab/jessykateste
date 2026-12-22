# Avental Flow

Crie um SaaS web simples, funcional e operacional para gestão de produção, estoque e pagamento de uma pequena indústria artesanal de aventais cirúrgicos, seguindo rigorosamente as regras abaixo. Priorize controle, rastreabilidade e simplicidade. Nada de dashboards bonitos inúteis.

CONTEXTO DO NEGÓCIO

Existe o dono da empresa (admin).

Existem encarregadas, cada uma com sua própria equipe.

Existem costureiras (etapa 1).

Existem funcionárias de dobra e embalagem (etapa 2).

O pagamento é feito por produção, via PIX.

Material sai diariamente (segunda a sexta) por bairros.

Existe perda de material, que deve ser registrada.

Hoje tudo é feito via WhatsApp, papel e caneta (o sistema deve substituir isso).

HIERARQUIA DE USUÁRIOS

Administrador

Acesso total

Encarregada

Visualiza apenas sua equipe

Costureira

Registra apenas sua produção

Funcionária de dobra

Registra apenas dobra/embalagem

REGRAS FUNDAMENTAIS (NÃO QUEBRAR)

Só é pago o que foi PRODUZIDO, nunca o que foi pedido ou retirado.

Costura e dobra são etapas diferentes, com valores diferentes.

Sem registro diário → produção pendente → não entra no pagamento.

Perda não gera pagamento.

Nada pode ser apagado, apenas ajustado com histórico.

FUNCIONALIDADES OBRIGATÓRIAS
1. Cadastro

Usuários (com função)

Encarregadas e equipes

Modelos de avental

Valores:

valor por unidade costurada

valor por unidade dobrada

Bairros / rotas

2. Controle de Material (Logística)

Registro diário de:

data

bairro

encarregada

quantidade de material entregue

quantidade recolhida

Material entregue não gera pagamento

Saldo de material sempre visível

3. Produção – COSTURA

Lançamento diário:

costureira

modelo

quantidade costurada

data

Soma automática por período

Cruzamento com material entregue

4. Produção – DOBRA / EMBALAGEM

Lançamento diário:

funcionária

quantidade dobrada/embalada

data

Só conta peça que passou pela costura

Valor diferente da costura

5. Controle de Perdas (OBRIGATÓRIO)

Registro de perda com:

quantidade

etapa (costura ou dobra)

responsável

motivo (lista fechada, sem texto livre)

Perda entra como custo

Nunca entra em pagamento

6. Pagamentos

Apuração automática por período (semanal ou quinzenal)

Base:

costureiras → quantidade costurada

dobra → quantidade dobrada

Mostrar:

total produzido

valor a pagar

status do PIX (pendente / pago)

Pagamento sempre baseado em produção validada

7. Relatórios Essenciais

Produção por pessoa

Produção por equipe

Custos por período

Estoque atual

Diferença entre material entregue x produzido

Perdas por motivo e responsável

Exportar em PDF e Excel

REGRAS DE USO

Interface simples, pensada para celular.

Nada de termos técnicos.

Campos obrigatórios, sem salvar incompleto.

Sistema deve forçar disciplina operacional.

STACK / ARQUITETURA

SaaS web responsivo

Backend com banco relacional

Controle de permissões por tipo de usuário

Histórico de alterações

Pronto para escalar depois, mas funcional desde o dia 1

Objetivo final:
Eliminar WhatsApp, eliminar papel, eliminar discussão de número e garantir que quem produz recebe certo e quem não registra não recebe.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://jessykateste.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/56996207-5c0c-4053-ba86-eae23a6200eb).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
