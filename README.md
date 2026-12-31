# Coisas 3D - Gestão de estoque e vendas

- **Tela:** arquivos desta pasta, publicados pelo GitHub Pages.
- **Dados:** banco D1 da Cloudflare, acessado pelo Worker em `servidor/worker.js`.

O repositório é público. Nunca coloque aqui senhas, planilhas ou dados de clientes.

## 1. Criar o servidor na Cloudflare (uma vez)

1. No painel da Cloudflare, crie um banco **D1** chamado `c3d-gestao`.
2. Crie um **Worker** chamado `c3d-gestao`.
3. Em **Edit code**, apague o exemplo, cole todo o conteúdo de `servidor/worker.js` e clique em **Deploy**.
4. Nas configurações do Worker, adicione um **binding** do tipo D1: nome `DB`, banco `c3d-gestao`.
5. Adicione a variável `APP_SENHA`, do tipo **Secret**, com a senha da gestão (mínimo de 8 caracteres; prefira 12 ou mais).
6. Abra o endereço do Worker. Deve aparecer `{"servico":"Coisas 3D Gestão","ok":true}`.
7. Se o endereço for diferente do que está em `config.js`, corrija o arquivo.

As tabelas são criadas sozinhas no primeiro login.

## 2. Ligar o site no GitHub (uma vez)

No repositório: **Settings > Pages > Deploy from a branch > main > / (root) > Save**.

## 3. Uso

- **Vender:** lança o pedido e dá baixa no estoque depois da confirmação.
- **Encomendas:** produto personalizado, ou sem saldo, entra na fila de produção. O andamento e a data de entrega ficam em Vendas, abrindo o pedido.
- **Bonificar:** na tela Vender, marca peças que saem de graça, com motivo. Só no acesso com senha. O controle fica em Vendas.
- **Orçar:** calcula o preço da peça, gera a mensagem para o cliente e guarda os orçamentos. Os custos ficam em Parâmetros, no banco, e não neste repositório.
- **Orçamentos salvos:** na lista da Calculadora, dá para editar, excluir ou usar como base.
- **Orçamento que vira pedido:** com a situação Aprovado, o botão **Transformar em pedido** lança a venda direto do orçamento, informando se a peça ainda vai ser produzida, está pronta ou já foi entregue. Cada orçamento só tem um pedido valendo; se ele for cancelado, dá para transformar de novo. Orçamento dentro de uma solicitação em aberto vira pedido por ela.
- **Alterar a solicitação:** o vendedor muda o que pediu enquanto não virou pedido. Ela volta para análise, e a gestão vê o resumo do que mudou.
- **Notificações:** cada aparelho liga as suas. O vendedor é avisado quando o orçamento fica pronto; a gestão, quando chega solicitação ou pedido da vitrine. Usa Web Push (`notificacoes.js`, `sw.js`), sem serviço pago. A chave fica no banco.
- **Foto no orçamento:** uma por peça, enviada ao cliente com a mensagem do WhatsApp (`envio.js`). No computador ela fica copiada, para colar na conversa.
- **Peças sob medida (em Orçar):** o vendedor solicita com fotos e medidas, a gestão responde com custo, preço e imagem, e o vendedor transforma em pedido de produção. A gestão pode acrescentar peças, calcular cada uma na calculadora completa, vincular orçamentos já salvos e deixar fora peças pedidas.
- **Vendas:** relatórios com filtros, e cancelamento de pedido (os itens voltam para o estoque).
- **Corrigir dados:** abrindo o pedido em Vendas, a gestão corrige cliente, vendedor, data, pagamento, desconto e observação. Para trocar produtos, cancele e lance de novo.
- **A receber:** ao concluir o pedido, informa se já foi pago ou a data combinada. Em Vendas, a lista A receber mostra o que falta, com filtro e o botão **Recebi**. Só a gestão marca o recebimento.
- **Estoque:** cadastro, entradas, saídas, contagem e importação de CSV.
- **Categorias:** criadas no botão Categorias do Estoque, onde também se marca os produtos de cada uma. Filtram Vender, Vendas, Estoque e Movimentos.
- **Vitrine (pasta `loja`):** página pública onde o cliente escolhe e envia o pedido, sem login. O servidor só entrega produtos marcados para aparecer, sem custo nem quantidade. O pedido só vira venda quando a gestão confirma em Vendas.
- **Fotos e vídeos:** no cadastro do produto, até 8 fotos extras e 3 vídeos (WebM ou MP4, até 30 MB cada, 300 MB no total). Ficam no banco, em partes. Os vendedores abrem em **Ver detalhes**.
- **Excluir ou data fim:** produto sem venda pode ser excluído. Com venda, só recebe data fim, que pode ser retirada depois.
- **Movimentos:** histórico de tudo que entrou e saiu.

## Testes

Em **Conta > Ligar modo de teste**, tudo o que for gravado é apagado ao encerrar, e o estoque volta ao que era. Vale para todos ao mesmo tempo. Um teste feito fora desse modo pode ser apagado: cancele o pedido, abra em Vendas (Situação: Canceladas) e use **Era teste: apagar**.

## Acessos

- **Jellison e Jordania** entram com a senha (`APP_SENHA`) e veem tudo.
- **Teresinha** entra por um link pessoal, sem senha, e só vê Vender, Orçar (peças sob medida dela), as próprias vendas (sem custo nem lucro) e a consulta de estoque. O link é criado, trocado ou cancelado em **Conta**.

Trocar a `APP_SENHA` desconecta os aparelhos da gestão. O link da Teresinha continua valendo.
Para mudar vendedores ou formas de pagamento, edite as listas do começo de `servidor/worker.js` e publique o Worker de novo.

Ao publicar uma mudança nos arquivos do site, aumente o número `?v=` em `index.html`, para os aparelhos buscarem a versão nova.
