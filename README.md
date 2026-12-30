<p align="center"><img src="assis_vigia/logo.png" alt="Assis Vigia" width="320"></p>

<p align="center">Detecção leve de pessoas, animais e veículos nas câmeras do seu Home Assistant.<br>Em inglês e português, no seu servidor, sem nuvem e sem mensalidade.</p>

<p align="center"><img src="docs/imagens/inicio.jpg" width="24%" alt="Tela inicial com as câmeras"> <img src="docs/imagens/eventos.jpg" width="24%" alt="Eventos do dia"> <img src="docs/imagens/analise.jpg" width="24%" alt="Análise do movimento"> <img src="docs/imagens/automacoes.jpg" width="24%" alt="Automações"></p>

> *Assis Vigia is a lightweight, fully local object detection app for Home Assistant cameras. The interface is available in English (default) and Portuguese; the docs are in Brazilian Portuguese only.*

## O que ele faz
- **Detecta** pessoas, cachorros, gatos, carros, motos, bicicletas, caminhões e ônibus.
- **Avisa no celular** com foto, dizendo onde foi: "Pessoa na porta".
- **Reconhece movimento suspeito** de madrugada ou com o alarme da casa armado.
- **Aciona a casa:** luzes, sirenes, cenas e scripts, com regras feitas na tela.
- **Guarda o histórico** com filtros, etiquetas, gráficos e vídeo do dia.
- **Protege contra enganos:** pede confirmação antes de parar o monitoramento, mostra quem mudou cada opção e permite desfazer.
- **Fala inglês e português:** começa em inglês; troque em **Settings > Language · Idioma**.
- **Acompanha o tema** do seu painel, claro ou escuro, no celular e no computador.

## Requisitos
- Home Assistant com loja de apps (Home Assistant OS), em processador `amd64` ou `aarch64`.
- Câmeras já adicionadas ao Home Assistant, como entidades `camera.`.
- Aplicativo oficial do Home Assistant no celular, para receber os avisos.

## Instalação
[![Adicionar repositório](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fdevmatheusassis%2Fassis-vigia)

Ou faça à mão:
1. Vá em **Configurações > Apps > Loja de apps**.
2. No menu **⋮**, abra **Repositórios** e adicione `https://github.com/devmatheusassis/assis-vigia`.
3. Procure por **Assis Vigia** e toque em **Instalar**. A montagem é feita no seu servidor e leva alguns minutos.
4. Inicie, ligue **Mostrar na barra lateral** e siga os [primeiros passos](assis_vigia/DOCS.md#primeiros-passos).

## Telas

| | | |
|---|---|---|
| ![Foto da detecção](docs/imagens/foto.jpg) | ![Ajustes da câmera](docs/imagens/camera.jpg) | ![Confirmação](docs/imagens/confirmacao.jpg) |
| Foto com zoom e etiquetas | Áreas e regras por câmera | Confirmação antes de parar |
| ![Alterações](docs/imagens/alteracoes.jpg) | ![Ajustes](docs/imagens/ajustes.jpg) | ![Cartão no painel](docs/imagens/cartao.jpg) |
| Quem mudou, com desfazer | Ajustes por assunto | Cartão no painel |

![No computador, tema escuro](docs/imagens/computador.jpg)

As imagens são de uma casa fictícia, desenhada para os testes.

## Privacidade
- A IA roda no seu servidor. As imagens não vão para nenhum serviço do Assis Vigia.
- As fotos só abrem para quem fez login no Home Assistant.
- Os avisos usam o sistema de notificações do próprio Home Assistant, que passa pelos servidores dele, do Google ou da Apple.
- Detalhes em [SECURITY.md](SECURITY.md).

## Limites
- É um projeto pessoal, sem garantia. **Não substitui um sistema de alarme profissional.**
- A IA erra: pode deixar de ver alguém ou confundir objetos, principalmente à noite ou com o sol de frente.
- O Assis Vigia analisa fotos em sequência. Não grava vídeo contínuo.
- Filme só o que você pode filmar. Avise moradores e visitas e respeite a privacidade dos vizinhos.

## Ajuda e contribuição
Veja a [documentação](assis_vigia/DOCS.md). Se não resolver, [abra um relato](https://github.com/devmatheusassis/assis-vigia/issues) **sem fotos da sua casa, endereços ou senhas**. Para mexer no código, leia [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença e créditos
Desenvolvido por **[Matheus Henrique de Assis](https://www.linkedin.com/in/matheusdeassis)**.

Código sob licença [MIT](LICENSE). Modelos YOLOX e ícones têm licença própria: veja [CREDITOS.md](CREDITOS.md). Projeto independente, sem ligação com o Home Assistant.
