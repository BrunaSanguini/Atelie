# Ateliê

App desktop para organizar projetos de tricô, crochê e ponto cruz: receitas, materiais, listas, quadros de ideias e um assistente que faz as contas. Abre em janela própria, funciona sem internet e guarda tudo no computador.

## O que tem

- **Projetos e receitas:** ficha, fotos, arquivos, passo a passo, contador de carreiras e progresso por cor no ponto cruz.
- **Materiais:** um inventário só para todos os artesanatos. A receita mostra o que já tenho, o que está separado para outro projeto e o que falta comprar.
- **Prioridade:** a fila do que fazer, com prazos e o filtro "Posso começar hoje".
- **Listas e quadro livre** em cada artesanato, com fotos, títulos, notas formatadas, documentos com exportação em PDF, Markdown e texto, listas de marcar, cartões de cor, etiquetas, setas, traços e comentários.
- **Para organizar:** lugar rápido para guardar uma ideia, um link ou uma foto.
- **Consulta:** agulhas, weights, abreviações em inglês, tecidos e termos.
- **Assistente:** o Ollama entende a pergunta e escolhe a conta; quem calcula é o app. Sem o Ollama, as contas continuam funcionando.
- **Artesanatos novos:** dá para criar outros, com cor, ícone, categorias e campos próprios.
- Busca geral (Ctrl+K), Desfazer e Refazer (Ctrl+Z e Ctrl+Y) e backup.

## Instalar no Windows

```bash
npm install
npm run dist       # gera release/Atelie Setup <versão>.exe
```

Rode o instalador. Como o app não é assinado, o SmartScreen pode avisar na primeira vez: **Mais informações → Executar assim mesmo**.

`npm run dist:dir` gera só a pasta `release/win-unpacked`, com o `Atelie.exe` pronto para abrir sem instalar.

## Cadastrar no My Collection

Em **Adicionar app**, use **Começar de um modelo → Ateliê** e escolha a pasta que tem o `Atelie.exe`. Se o modelo não aparecer, preencha:

| Campo | Valor |
| --- | --- |
| Nome | Ateliê |
| Tipo | Executável |
| Diretório do projeto | a pasta com o `Atelie.exe` |
| Comando de inicialização | `Atelie.exe` |
| URL | deixe vazio |
| Abrir em | Nenhum (o app já abre a própria janela) |

Fechar a janela do Ateliê deixa o app como parado no hub. **PARAR** também funciona: cada mudança é gravada na hora.

## Atalhos do quadro

| Para | Faça |
| --- | --- |
| Mover a tela | rodinha ou dois dedos no touchpad; ou arraste com espaço, botão direito, botão do meio ou a ferramenta Mão |
| Zoom | Ctrl + rodinha, pinça no touchpad, Ctrl `+`, Ctrl `-` e Ctrl `0` |
| Selecionar vários | arraste a partir de um espaço vazio, ou Shift + clique |
| Selecionar tudo, duplicar, apagar | Ctrl+A, Ctrl+D, Delete |
| Mudar o tamanho | canto do item, que leva a letra junto; a borda direita muda só a largura e a de baixo, só a altura da nota |
| Sair do texto e da seleção | Esc |

## Publicar uma versão

O My Collection mostra o botão **Atualizar** quando existe uma release mais nova que a versão instalada.

Aumente a `version` no `package.json` e envie para a `main`. O `.github/workflows/publicar.yml` monta o app no Windows e cria a release com os dois arquivos que o hub procura: `atelie-<versão>-windows-x64.zip` e o `.sha256`. Sem versão nova, nada é publicado.

Para gerar os mesmos arquivos no seu computador, rode `npm run pacote`. Eles ficam na pasta `release`.

## Assistente

1. Instale o [Ollama](https://ollama.com) e baixe um modelo, por exemplo `ollama pull llama3.1:8b`.
2. Em **Configurações → Assistente**, confira o modelo e clique em **Testar conexão**.

## Onde ficam os dados

Em `%USERPROFILE%\.atelie`. Dá para trocar em Configurações.

| Pasta | Conteúdo |
| --- | --- |
| `dados` | um JSON por assunto: projetos, materiais, listas, quadros… |
| `arquivos` | fotos e receitas |
| `copias` | cópias automáticas em zip |

Desinstalar o app não apaga essa pasta. Um arquivo de dados com erro é copiado como `.corrompido-<data>.json` antes de o app recomeçar aquele assunto.

## Desenvolver

Electron, Angular e TypeScript, com Node.js 22.12 ou mais novo.

```bash
npm run dev        # Angular com recarga automática + janela do Electron (F12 abre o DevTools)
npm run electron   # compila tudo e abre como no app instalado
```

```
shared/            tipos dos dados e contrato entre a interface e o Electron
electron/
  main.ts          janela, protocolo atelie:// e pedidos da interface
  ollama.ts        conversa com o Ollama
  storage/         pasta de dados, gravação dos JSON e backup
src/app/
  core/
    store.ts       todos os dados, gravação e histórico de Desfazer
    inventory.ts   cruza materiais e receitas
    calculators.ts contas de pontos, fio, tecido e meadas
    assistant.ts   pergunta → Ollama → conta
    search.ts      busca geral
    catalog.ts     artesanatos iniciais, categorias, campos e ícones
    reference.ts   tabelas da Consulta
  ui/              peças usadas em várias telas
  pages/           uma pasta por tela
    board/         quadro: geometria, notas, documentos, listas, cores e barra de formatação
```

Para criar um campo novo nos dados, comece por `shared/models.ts`. Dados antigos sem esse campo continuam abrindo, então trate a ausência dele na leitura.
