# Como contribuir

## Rodar sem Home Assistant
```
pip install numpy pillow websocket-client
python testes/simular.py
```
Abra `http://localhost:8099/painel?tema=escuro`. As câmeras, as pessoas e as detecções são inventadas. Para ver em inglês, use `IDIOMA=en`.

## Testar
```
python testes/testar.py
```
O simulador troca a IA por respostas prontas. Mudanças na detecção precisam ser testadas com câmeras de verdade.

## Refazer os prints
Precisa de Node e Playwright. Com o simulador ligado, rode `node testes/prints.js` (com `IDIOMA=en` nos dois, saem os prints em inglês). As cenas são desenhadas por `node testes/cenas.js`. Os prints do cartão (`cartao*.jpg`) são feitos à parte, em um Home Assistant de teste.

## Onde está cada coisa
| Arquivo | Função |
|---|---|
| `assis_vigia/app.py` | Servidor, câmeras, IA, avisos e automações |
| `assis_vigia/web/` | Tela do Assis Vigia, sem bibliotecas |
| `assis_vigia/web/en.js` | Textos da tela em inglês |
| `assis_vigia/card.js` | Cartão do painel |
| `testes/` | Simulador, testes e cenas |

## Antes de enviar
- `README.md` e `DOCS.md` são em inglês; atualize junto as versões `.pt-BR.md`.
- Textos da tela em português simples, marcados com tr`...` (em `app.py`, `tr("...")`), e a versão em inglês em `assis_vigia/web/en.js` (ou em `EN`, no `app.py`). Confira com `node testes/idiomas.js`.
- Nada que aumente o uso de processador sem uma opção para desligar.
- A cada versão, mude o número em `assis_vigia/config.yaml`, `assis_vigia/app.py`, `assis_vigia/CHANGELOG.md` e `assis_vigia/DOCS.md` e `assis_vigia/DOCS.pt-BR.md`.
- Nunca envie fotos de câmeras reais, endereços ou senhas.
