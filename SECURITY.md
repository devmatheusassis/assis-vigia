# Segurança e privacidade

## O que o app acessa
- **API do Home Assistant:** lê câmeras e estados, envia avisos e aciona o que você escolher nas automações.
- **Pasta de configuração:** usada para instalar o cartão em `www/assis-vigia-card.js`. O Assis Vigia não lê nem altera outros arquivos dela.
- **Pasta de mídia:** guarda em `media/assis_vigia` as fotos dos avisos e do cartão.
- **Internet:** só na instalação, para baixar bibliotecas e modelos.

## Proteções
- A tela só atende pedidos vindos do próprio Home Assistant e não abre porta na rede.
- As fotos exigem login. O link do toque no aviso é assinado, vale 24 horas e só abre aquela foto.
- `www/assis-vigia-card.js` é público, como tudo em `/local`, mas só tem o código do cartão.

Qualquer usuário do Home Assistant com acesso à tela do Assis Vigia pode mudar os ajustes. As mudanças ficam em **Ajustes > Alterações**.

## Encontrou uma falha?
Não abra um relato público. Use **Security > Report a vulnerability** no GitHub.
