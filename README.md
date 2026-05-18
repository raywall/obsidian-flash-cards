# Obsidian Flash Cards

Plugin para Obsidian que exibe flashcards na sidebar direita a partir da nota markdown ativa.

O codigo do plugin fica em `plugin/` e os artefatos gerados ficam em `bin/`.

A versao mobile iPhone fica em `app/FlashCardsMobile.xcodeproj`.

## Formato esperado

Crie cards usando titulos com `CARD`:

```markdown
### CARD 1: O Cenario Macro
[GATILHO: Visao de Negocio]
* **Carteira Atual:** **R$ 78,6 Bilhoes**
* **Crescimento:** **4,4%**
* **Link para a proxima fase:** "Agora vamos falar de pricing..."
```

O plugin extrai:

- titulo do card pelo heading `CARD`;
- gatilho pela primeira linha entre colchetes;
- conteudo pelo markdown restante;
- transicao por linhas que contenham `Link para a proxima fase` ou `Transicao`.

## Desenvolvimento

```bash
make install
make build
```

Para desenvolvimento com rebuild automatico:

```bash
make dev
```

Para publicar no Obsidian local:

```bash
make deploy
```

Por padrao, o deploy usa a variavel `OBSIDIAN_FOLDER` como raiz do vault e copia o plugin para:

```text
$(OBSIDIAN_FOLDER)/.obsidian/plugins/obsidian-flash-cards
```

Tambem e possivel sobrescrever no comando:

```bash
make deploy OBSIDIAN_FOLDER="/caminho/do/vault"
```
# obsidian-flash-cards
