# Assis Vigia

Detecta pessoas, animais e veículos nas câmeras que já estão no seu Home Assistant. Tudo é processado na sua casa.

[English](https://github.com/devmatheusassis/assis-vigia/blob/main/assis_vigia/DOCS.md) · **Português**

## Idioma
O Assis Vigia começa em inglês. Para usar em português, abra **Settings** (última aba) e, em **Language · Idioma**, toque em **Português**. A escolha vale para todos os aparelhos e muda também os avisos, o registro e o cartão. Os nomes dos sensores não mudam.

A mensagem do aviso acompanha o idioma se você não a tiver alterado. Os nomes que você criou, como locais, etiquetas e automações, ficam como estão.

## Primeiros passos
1. Inicie o app e ligue **Mostrar na barra lateral**.
2. Em **Ajustes > Câmeras**, escolha as câmeras.
3. Em **Ajustes > Avisos**, marque os celulares e toque em **Enviar aviso de teste**.
4. No **Início**, ligue o monitoramento.

O celular precisa ter o aplicativo oficial do Home Assistant com as notificações permitidas.

## Detecção
Em **Ajustes > Detecção**, comece pelo perfil **Equilibrado**. Se o processador ficar muito ocupado, use **Econômico** ou aumente o tempo em **Analisar a cada**.
Em cada câmera dá para escolher a área monitorada, o que detectar, a sensibilidade, o horário e as regras de aviso.
**Locais marcados** (porta, portão, calçada) deixam o aviso mais claro: "Pessoa na porta".

## Movimento suspeito e modo alarme
- **Suspeito:** quem aparece de madrugada ou com o alarme da casa armado gera um aviso prioritário.
- **Modo alarme:** liga sirene e luzes e repete o aviso até alguém confirmar. Vem desligado.
- Para seguir um painel de alarme, como o Alarmo, ligue **Seguir o painel de alarme** em **Ajustes > Movimento suspeito**.

## Cartão no painel
1. Em **Configurações > Painéis > ⋮ > Recursos**, adicione `/local/assis-vigia-card.js?v=1.1.0` como **Módulo JavaScript**.
2. No painel, adicione o cartão **Assis Vigia: detecções**, ou use:

```yaml
type: custom:assis-vigia-card
title: Últimas detecções
layout: grid      # grid (grade) ou strip (faixa)
columns: 3
count: 9
camera: Entrada   # opcional: só uma câmera, pelo nome no Assis Vigia
filter: true
suspicious: false
```

Depois de atualizar o Assis Vigia, mude o número no fim do endereço para o navegador buscar a versão nova.

## Sensores e eventos

| Nome | O que é |
|---|---|
| `binary_sensor.assis_vigia_person`, `_car`, `_dog`, `_cat`, `_motorcycle`, `_bicycle`, `_truck`, `_bus` | Ligado por 15 s depois de cada detecção |
| `binary_sensor.assis_vigia_status` | Monitoramento funcionando em todas as câmeras |
| `binary_sensor.assis_vigia_alarme` | Modo alarme disparado |
| `sensor.assis_vigia_galeria` | Lista das fotos usadas pelo cartão |
| evento `assis_vigia_detection` | `type`, `score` e `camera` de cada detecção |

## Onde ficam as fotos
- **Histórico:** dentro do app, visível só na tela do Assis Vigia. Entra no backup do app.
- **Avisos e cartão:** cópias em `media/assis_vigia`. O Home Assistant só entrega a quem fez login, e elas também aparecem em **Mídia** para os usuários da casa.
- **Toque no aviso:** abre um link que vale 24 horas, só para aquela foto. Depois disso, ou se o Home Assistant reiniciar, veja a foto na tela do Assis Vigia.
- Para não publicar fotos no cartão, desligue **Ajustes > Sistema > Galeria no painel**.

## Problemas comuns
- **Algo não funciona:** use **Ajustes > Sistema > Verificar agora**. Ele testa conexão, IA, câmeras, espaço e avisos.
- **Avisos não chegam:** confira os aparelhos marcados, se os avisos estão silenciados e a permissão no celular.
- **Alarmes falsos:** aumente a **Confiança mínima** ou as **Confirmações** e reduza a área monitorada.
- **Fotos do cartão não aparecem:** a pasta de mídia padrão do Home Assistant precisa estar ativa. Se você definiu `media_dirs`, inclua `local: /media`.
