<p align="center"><img src="assis_vigia/logo.png" alt="Assis Vigia" width="320"></p>

<p align="center">Lightweight detection of people, animals and vehicles on your Home Assistant cameras.<br>Runs on your own server, in English or Portuguese, with no cloud and no subscription.</p>

<p align="center"><b>English</b> · <a href="README.pt-BR.md">Português</a></p>

<p align="center"><img src="docs/imagens/en/inicio.jpg" width="24%" alt="Home screen with the cameras"> <img src="docs/imagens/en/eventos.jpg" width="24%" alt="Events of the day"> <img src="docs/imagens/en/analise.jpg" width="24%" alt="Activity insights"> <img src="docs/imagens/en/automacoes.jpg" width="24%" alt="Automations"></p>

## What it does
- **Detects** people, dogs, cats, cars, motorcycles, bicycles, trucks and buses.
- **Notifies your phone** with a photo and the place: "Person at the door".
- **Spots suspicious activity** at night or while your home alarm is armed.
- **Controls your home:** lights, sirens, scenes and scripts, with rules you set up on screen.
- **Keeps a history** with filters, tags, charts and a video of the day.
- **Protects against mistakes:** asks before monitoring stops, shows who changed each option and lets you undo it.
- **Follows your theme**, light or dark, on phones and computers.

## Requirements
- Home Assistant with the app store (Home Assistant OS), on an `amd64` or `aarch64` processor.
- Cameras already added to Home Assistant, as `camera.` entities.
- The official Home Assistant app on your phone, to receive notifications.

## Installation
[![Add repository](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fdevmatheusassis%2Fassis-vigia)

Or do it by hand:
1. Go to **Settings > Apps > App store**.
2. In the **⋮** menu, open **Repositories** and add `https://github.com/devmatheusassis/assis-vigia`.
3. Find **Assis Vigia** and select **Install**. It is built on your server, which takes a few minutes.
4. Start it, turn on **Show in sidebar** and follow the [first steps](assis_vigia/DOCS.md#first-steps).

## Screens

| | | |
|---|---|---|
| ![Detection photo](docs/imagens/en/foto.jpg) | ![Camera settings](docs/imagens/en/camera.jpg) | ![Confirmation](docs/imagens/en/confirmacao.jpg) |
| Photo with zoom and tags | Areas and rules per camera | Confirmation before stopping |
| ![Changes](docs/imagens/en/alteracoes.jpg) | ![Settings](docs/imagens/en/ajustes.jpg) | ![Dashboard card](docs/imagens/en/cartao.jpg) |
| Who changed what, with undo | Settings by topic | Dashboard card |

![On a computer, dark theme](docs/imagens/en/computador.jpg)

The images show a fictional house, drawn for testing.

## Privacy
- The AI runs on your server. Images are not sent to any Assis Vigia service.
- Photos only open for people logged in to Home Assistant.
- Notifications use Home Assistant's own notification system, which goes through its servers and Google's or Apple's.
- Details in [SECURITY.md](SECURITY.md) (in Portuguese).

## Limits
- This is a personal project, with no warranty. **It does not replace a professional alarm system.**
- The AI makes mistakes: it can miss someone or confuse objects, especially at night or with the sun facing the camera.
- Assis Vigia analyzes a sequence of photos. It does not record continuous video.
- Only film what you are allowed to film. Tell residents and visitors, and respect your neighbors' privacy.

## Help and contributing
See the [documentation](assis_vigia/DOCS.md). If that does not solve it, [open an issue](https://github.com/devmatheusassis/assis-vigia/issues), in English or Portuguese, **without photos of your home, addresses or passwords**. To work on the code, read [CONTRIBUTING.md](CONTRIBUTING.md) (in Portuguese).

## License and credits
Developed by **[Matheus Henrique de Assis](https://www.linkedin.com/in/matheusdeassis)**.

The code is under the [MIT](LICENSE) license. The YOLOX models and the icons have their own licenses: see [CREDITOS.md](CREDITOS.md). Independent project, not affiliated with Home Assistant.
