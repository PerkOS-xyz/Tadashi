// The long-form pages in Brazilian Portuguese: How it works, Contact, Terms and the API page. Same sections, ids,
// links and code as the English version in docs.ts. Placeholders such as `{fee}` are filled in by getDoc.
import type { Doc, DocSlug } from "@/lib/content/docs";
import { SAMPLE_RECEIPT, TRY_IT, CODE_FIRST, CODE_CHECK, CODE_TOKENS, CODE_WALLET, CODE_CHANGES, CODE_WEBHOOK, CODE_USAGE, CODE_PAY, CODE_X402, CODE_ERROR, ASK_KEY, OPENAPI_URL, CONTACT_EMAIL } from "@/lib/content/doc-constants";

// Kept here, not imported from docs.ts, so docs.ts can import this file without a circular import.
const X_HANDLE = "PerkOS_Tadashi";
const ISSUES_URL = "https://github.com/PerkOS-xyz/Tadashi/issues";

const how: Doc = {
  metaTitle: "Como funciona · Tadashi",
  metaDesc: "O que o Tadashi verifica numa ação tokenizada na Solana antes de você comprar: quem pode comprá-la, o que o emissor pode fazer com ela e a distância entre o preço e o fechamento estimado.",
  kicker: "Como funciona",
  title: "A verificação, explicada sem jargão",
  lead: "O Tadashi é a verificação que você faz numa ação tokenizada na Solana antes de comprar. Leva segundos, é grátis e não pede a sua carteira.",
  cta: { href: TRY_IT, label: "Teste com a Nvidia" },
  sections: [
    {
      id: "token",
      title: "O que é uma ação tokenizada",
      body: [
        "Uma ação tokenizada é um token na Solana que acompanha o preço de uma ação dos EUA, como Nvidia ou Tesla. Uma empresa, chamada emissor, cria o token e escreve as regras dele.",
        "A mesma ação pode existir como vários tokens, um por emissor. A Nvidia, por exemplo, tem tokens da xStocks, da Ondo, da Backpack e da Securitize. Eles acompanham a mesma ação, mas são tokens diferentes, com regras diferentes.",
        "Um token não é a ação em si. O que ele dá a você depende dos termos de cada emissor, então leia esses termos antes de comprar.",
      ],
    },
    {
      id: "check",
      title: "O que uma verificação mostra",
      body: ["Você escolhe uma ação e um valor em dólares. O Tadashi responde com uma frase e três fatos."],
      quote: "Você pode comprar 3 dos 4 tokens da Nvidia com uma carteira comum. Em 2 deles, o emissor pode tirar os tokens da sua carteira.",
      items: [
        { term: "Dá para comprar?", body: "Quais tokens uma carteira comum consegue comprar agora, e por que os outros não. O Tadashi lê as regras de cada token na Solana e pede à Jupiter uma cotação real para o seu valor." },
        { term: "O que o emissor pode fazer?", body: "Alguns emissores podem congelar seus tokens, tirá-los da sua carteira ou pausar todas as transferências. Esses poderes estão escritos no próprio token, e o Tadashi lê de lá." },
        { term: "Quanto você paga a mais?", body: "O preço total para o seu valor, com as taxas, comparado com o último fechamento estimado da ação. Você vê isso em porcentagem e em dólares." },
      ],
      link: { href: TRY_IT, label: "Ver a verificação da Nvidia com $500" },
    },
    {
      id: "blocked",
      title: "Por que um token não pode ser comprado",
      body: ["Quando uma carteira comum não consegue comprar um token, o Tadashi diz qual destes três motivos se aplica."],
      items: [
        { term: "Só carteiras aprovadas pelo emissor", body: "O token só deixa que carteiras aprovadas pelo emissor o tenham. Uma compra comum falharia." },
        { term: "Transferências pausadas", body: "O emissor pausou todas as transferências do token." },
        { term: "Sem rota agora", body: "A Jupiter não encontra um jeito de trocar por este token com o seu valor neste momento." },
      ],
      note: "Duas respostas não são fatos sobre o token. \"Não conseguimos uma cotação\" quer dizer que a Jupiter não respondeu a tempo, e \"regras não lidas\" quer dizer que nenhum nó da Solana respondeu. O Tadashi mostra essas respostas à parte, com um botão Tentar de novo, e nunca as conta como \"pode ser comprado\" nem como \"não pode ser comprado\".",
    },
    {
      id: "powers",
      title: "O que os poderes do emissor significam",
      items: [
        { term: "Congelar seus tokens", body: "O emissor pode bloquear seus tokens. Eles continuam na sua carteira, mas você não pode enviar nem vender até o emissor descongelar." },
        { term: "Tirá-los da sua carteira", body: "O emissor pode tirar os tokens da sua carteira sem a sua assinatura." },
        { term: "Pausar as transferências", body: "O emissor pode parar todas as transferências do token, para todos os detentores de uma vez." },
      ],
      note: "O Tadashi diz se um poder existe, não se o emissor vai usá-lo. Ele não julga esses poderes. Só mostra, para você saber antes de comprar.",
    },
    {
      id: "close",
      title: "O que \"fechamento estimado\" quer dizer",
      body: [
        "A bolsa dos EUA fecha às 16h, horário de Nova York. Os tokens continuam sendo negociados depois disso, à noite e nos fins de semana, então o preço deles pode se afastar do preço da ação.",
        "O Tadashi mede o fechamento com os próprios tokens: pega o preço dos tokens mais negociados daquela ação às 16h e usa o valor do meio. Nos nossos testes, ele ficou a cerca de 1% do fechamento oficial.",
        "É uma estimativa, não uma cotação oficial da ação, e o app avisa isso ao lado do número.",
      ],
    },
    {
      id: "flags",
      title: "Quando um token diz \"Verifique antes de comprar\"",
      body: [
        "Antes de mostrar um token, o Tadashi faz as próprias verificações nos dados. Os tokens da mesma ação batem entre si? A cotação ao vivo bate com o preço listado? Há liquidez suficiente para o seu valor? Com a bolsa aberta, o token está perto do fechamento?",
        "Um token que falha em uma delas fica marcado com \"Verifique antes de comprar\", com o motivo ao lado.",
      ],
    },
    {
      id: "receipt",
      title: "O recibo",
      body: [
        "Qualquer verificação pode ser selada num recibo. O recibo guarda exatamente o que o Tadashi mostrou, e quando. A impressão digital dele, um código curto calculado a partir do texto, fica gravada na Solana. Se alguém alterasse o recibo depois, até o próprio Tadashi, a impressão digital não bateria mais.",
        "Qualquer pessoa com o link pode tocar em \"Conferir no seu navegador\". O navegador dela calcula a impressão digital de novo e lê a mesma na Solana, sem passar pelo Tadashi.",
        "Um recibo registra o resultado. Ele não garante que as fontes estavam certas, e a impressão digital dele não pode ser apagada da Solana.",
      ],
      link: { href: SAMPLE_RECEIPT, label: "Abrir um recibo real" },
    },
    {
      id: "wallet",
      title: "Verifique o que você já tem",
      body: [
        "Em Meu painel, você pode conectar sua carteira ou colar o endereço de qualquer carteira. O Tadashi lista os tokens de ações que ela tem e diz, para cada um, o que o emissor pode fazer.",
        "Colar um endereço não conecta nem assina nada: o que uma carteira tem é público na Solana.",
      ],
      link: { href: "/app", label: "Ir para Meu painel" },
    },
    {
      id: "buy",
      title: "Comprar é opcional",
      body: [
        "Se você decidir comprar, pode fazer isso na mesma página. A troca acontece na Jupiter e a sua própria carteira assina. O Tadashi nunca fica com o seu dinheiro nem com as suas chaves.",
        "As compras feitas pelo Tadashi têm uma taxa de {fee}. Ela já está incluída no preço que você vê antes de assinar.",
        "Comprar dentro do app não está disponível para pessoas dos EUA, nem no Reino Unido, Canadá ou Austrália. A verificação, o recibo e o painel funcionam em qualquer lugar.",
      ],
    },
    {
      id: "limits",
      title: "O que o Tadashi não faz",
      list: [
        "Não faz recomendação de investimento e não diz qual token comprar.",
        "Não fica com o seu dinheiro, os seus tokens nem as suas chaves.",
        "Não emite tokens e não faz parte de nenhum emissor.",
        "Não garante um preço: as cotações mudam a cada segundo, e a que vale é a que sua carteira mostra quando você assina.",
      ],
    },
    {
      id: "data",
      title: "De onde vêm os dados",
      items: [
        { term: "CoinGecko", body: "Quais tokens existem, os preços listados e o histórico de preços." },
        { term: "Jupiter", body: "Cotações ao vivo para o seu valor, e a troca se você comprar." },
        { term: "Solana", body: "As regras de cada token, o que uma carteira tem e os recibos." },
      ],
    },
    {
      id: "cost",
      title: "Quanto custa",
      body: [
        "A verificação, o recibo e o painel são grátis.",
        "O Tadashi ganha com a taxa de {fee} nas compras feitas pelo app, e com uma API para carteiras, bots e apps que querem fazer essas verificações dentro do próprio produto.",
      ],
      link: { href: "/contact", label: "Perguntar sobre a API" },
    },
  ],
};

const contact: Doc = {
  metaTitle: "Contato · Tadashi",
  metaDesc: "Como falar com a equipe do Tadashi: dúvidas, um número que parece errado ou a API.",
  kicker: "Contato",
  title: "Escreva para nós",
  lead: "Uma dúvida, um número que parece errado ou interesse na API. Lemos tudo, em inglês e em espanhol.",
  sections: [
    {
      id: "reach",
      title: "Onde falar com a gente",
      items: [
        { term: "E-mail", body: "Para qualquer assunto, inclusive a API.", link: { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL } },
        { term: "X", body: "Perguntas curtas e novidades do produto.", link: { href: `https://x.com/${X_HANDLE}`, label: `@${X_HANDLE}` } },
        { term: "GitHub", body: "Erros e ideias sobre o código, que é aberto.", link: { href: ISSUES_URL, label: "Abrir uma issue" } },
      ],
    },
    {
      id: "wrong",
      title: "Se um número parecer errado",
      body: [
        "Envie o link da página ou, de preferência, sele a verificação e envie o link do recibo. Um recibo guarda exatamente o que o Tadashi mostrou, e quando, então conseguimos ver a mesma coisa que você viu.",
        "Conte o que você esperava ver e onde viu.",
      ],
    },
    {
      id: "api",
      title: "A API",
      body: ["A mesma verificação pode rodar dentro da sua carteira, bot ou app. Conte o que você está construindo e mais ou menos quantas verificações por dia você precisa."],
      link: { href: "/developers", label: "Ver a API e os planos" },
    },
    {
      id: "cant",
      title: "Em que não podemos ajudar",
      list: [
        "Não podemos dizer o que comprar ou vender.",
        "Não podemos recuperar, congelar nem mover tokens: o Tadashi nunca tem acesso à sua carteira.",
        "Para um problema com o próprio token, escreva para o emissor dele.",
      ],
    },
    {
      id: "who",
      title: "Quem está por trás do Tadashi",
      body: ["O Tadashi é feito pela PerkOS LLC, uma empresa dos Estados Unidos."],
      link: { href: "/terms", label: "Ler os termos de uso" },
    },
  ],
};

const terms: Doc = {
  metaTitle: "Termos de uso · Tadashi",
  metaDesc: "Os termos para usar o Tadashi: o que ele é, o que não é, como a compra funciona, o que um recibo torna público e quais dados são guardados.",
  kicker: "Termos de uso",
  title: "Termos de uso",
  lead: "As regras para usar o Tadashi, em palavras simples. Ao usar o tadashi.app, você as aceita. Se você não concordar, por favor não use.",
  updated: "Última atualização: 15 de dezembro de 2026",
  sections: [
    {
      id: "short",
      title: "A versão curta",
      list: [
        "O Tadashi mostra fatos sobre ações tokenizadas. Não é recomendação de investimento.",
        "Os dados vêm de outros serviços e podem estar atrasados ou errados. Você decide, e a decisão é sua.",
        "O Tadashi nunca fica com o seu dinheiro, os seus tokens nem as suas chaves.",
        "Comprar é opcional, tem uma taxa de {fee} e não está disponível para pessoas dos EUA, nem no Reino Unido, Canadá ou Austrália.",
        "Um recibo é público e a impressão digital dele fica na Solana para sempre.",
      ],
    },
    {
      id: "who",
      title: "Quem somos",
      body: ["O Tadashi é um produto da PerkOS LLC, uma empresa dos Estados Unidos. Nestes termos, \"Tadashi\" e \"nós\" significam a PerkOS LLC, e \"o app\" significa o tadashi.app e a API dele."],
    },
    {
      id: "service",
      title: "O que é o Tadashi",
      body: [
        "O Tadashi é uma ferramenta de informação. Ele lê dados públicos sobre ações tokenizadas na Solana e os mostra em palavras simples: quais tokens uma carteira comum consegue comprar, o que cada emissor pode fazer com o seu token e como o preço se compara com o fechamento estimado.",
        "Você precisa ser maior de idade no lugar onde mora para usar o app.",
      ],
    },
    {
      id: "advice",
      title: "Não é recomendação de investimento",
      body: [
        "Nada no app é recomendação financeira, de investimento, jurídica ou tributária. O Tadashi não recomenda nenhum token, emissor ou negociação.",
        "Ações tokenizadas podem perder valor, e os emissores podem congelá-las, movê-las ou pausá-las. Você toma as suas próprias decisões e é responsável por elas.",
      ],
    },
    {
      id: "data",
      title: "Os dados",
      body: [
        "Os dados vêm de outros serviços: CoinGecko, Jupiter e nós da Solana. Eles podem estar atrasados, incompletos ou errados, e esses serviços podem parar de responder.",
        "O \"fechamento estimado\" é uma estimativa do próprio Tadashi, não uma cotação oficial da ação. As cotações mudam a cada segundo. Um emissor pode mudar as regras de um token depois que você o verificar.",
        "O app é oferecido como está, sem garantias de nenhum tipo.",
      ],
    },
    {
      id: "issuers",
      title: "Tokens e emissores",
      body: [
        "O Tadashi não emite tokens e não faz parte de nenhum emissor, da Jupiter, da CoinGecko nem da Solana, nem tem o endosso deles. Os nomes pertencem aos seus donos.",
        "O que um token dá a você depende dos termos do emissor dele. Leia esses termos antes de comprar.",
      ],
    },
    {
      id: "buying",
      title: "Comprar pelo app",
      body: [
        "Comprar é opcional. A troca é executada pela Jupiter e assinada pela sua própria carteira. O Tadashi prepara a transação e nunca fica com o seu dinheiro nem com as suas chaves.",
        "As compras feitas pelo Tadashi têm uma taxa de {fee}, incluída no preço mostrado antes de você assinar. A rede Solana também cobra a própria taxa, que é pequena.",
        "Uma transação na Solana é definitiva. O Tadashi não pode cancelá-la, revertê-la nem reembolsá-la.",
        "Comprar dentro do app não está disponível para pessoas dos EUA, nem para pessoas no Reino Unido, Canadá ou Austrália. Antes de comprar, você declara que não é residente dos EUA. Você não deve usar VPN nem qualquer outro meio para contornar isso, e é responsável por cumprir as leis do lugar onde mora.",
      ],
    },
    {
      id: "receipts",
      title: "Recibos",
      body: [
        "Um recibo é público: qualquer pessoa com o link pode abri-lo. Ele mostra a verificação e, se incluir uma compra, o endereço da carteira e a transação dessa compra.",
        "A impressão digital de cada recibo fica gravada na Solana e não pode ser apagada, nem por você nem por nós.",
        "Um recibo registra o que o Tadashi mostrou naquele momento. Não é uma garantia de que os dados estavam certos.",
      ],
    },
    {
      id: "wallet",
      title: "Sua carteira",
      body: [
        "Conectar uma carteira é opcional. A conexão é feita pela Dynamic, um serviço à parte, com termos próprios. O Tadashi não pode assinar nada por você: cada transação precisa da sua aprovação na sua carteira.",
        "O que uma carteira tem é público na Solana. Quando você cola um endereço, o Tadashi lê esses dados públicos e não guarda o endereço.",
        "Você é responsável pela sua carteira e pelas suas chaves. Nunca compartilhe sua frase secreta; o Tadashi nunca vai pedi-la.",
      ],
    },
    {
      id: "privacy",
      title: "Privacidade",
      body: [
        "Não há contas nem rastreadores de publicidade. O app guarda o seu idioma num cookie e algumas preferências no seu navegador.",
        "Contamos visitas e etapas, como \"uma verificação foi selada\", em totais por dia. Essas contagens não têm cookies, endereços de rede nem endereços de carteira.",
        "Para impedir abusos, o servidor usa o seu endereço de rede para limitar o número de pedidos. Ele guarda apenas um código feito a partir dele, por um dia no máximo. Se muitas páginas forem abertas da sua conexão e você tocar em Continuar, um cookie com um número aleatório lembra disso por um dia. A Vercel, que hospeda o app, pode verificar no seu navegador que foi uma pessoa que tocou, e lembra disso por uma hora. As empresas que hospedam o app e conectam as carteiras recebem os dados técnicos que qualquer site recebe, como o seu endereço de rede.",
        "O que guardamos é o que você escolhe criar: os seus recibos e, se você pegar uma chave grátis da API, o endereço da carteira dona da chave e quantas chamadas ela faz.",
      ],
    },
    {
      id: "use",
      title: "Uso justo",
      list: [
        "Não sobrecarregue o app nem tente quebrá-lo.",
        "Não apresente os resultados do Tadashi como recomendação nem como garantia.",
        "Para uso automatizado, peça acesso à API. Podemos limitar ou bloquear o tráfego que prejudique o serviço.",
      ],
    },
    {
      id: "api",
      title: "A API",
      body: [
        "A API precisa de uma chave. Uma chave é para um único cliente: não a compartilhe, não a publique e não a revenda. Cada plano tem um limite de chamadas, e podemos desligar uma chave usada para contornar os limites ou para prejudicar o serviço.",
        "Os planos pagos são pagos em USDC na Solana, por 30 dias de cada vez, e não são renovados sozinhos. Um pagamento na Solana não pode ser revertido.",
        "Tudo o que estes termos dizem sobre os dados, sobre recomendação e sobre responsabilidade vale também para a API.",
      ],
      link: { href: "/developers", label: "A API e os planos" },
    },
    {
      id: "code",
      title: "O código",
      body: ["O código do Tadashi é aberto, sob a licença MIT, no GitHub. O nome Tadashi e o selo dele pertencem à PerkOS LLC."],
      link: { href: "https://github.com/PerkOS-xyz/Tadashi", label: "Ver o código no GitHub" },
    },
    {
      id: "liability",
      title: "Responsabilidade",
      body: ["Na medida em que a lei permite, a PerkOS LLC não é responsável por perdas que resultem do uso do app. Isso inclui perdas em negociações, dados atrasados ou errados, e qualquer coisa feita pelos emissores, pela Jupiter, pelas carteiras ou pela rede Solana."],
    },
    {
      id: "changes",
      title: "Mudanças",
      body: ["Podemos mudar o app ou estes termos. A data no topo mostra quando os termos mudaram pela última vez. Se você continuar usando o app depois de uma mudança, você aceita os novos termos."],
    },
    {
      id: "contact",
      title: "Contato",
      body: ["Dúvidas sobre estes termos:"],
      link: { href: `mailto:${CONTACT_EMAIL}`, label: CONTACT_EMAIL },
    },
  ],
};

const developers: Doc = {
  metaTitle: "API · Tadashi",
  metaDesc: "A verificação que o Tadashi faz numa ação tokenizada na Solana, como dados para a sua carteira, bot ou app: se uma carteira comum consegue comprá-la, o que o emissor pode fazer e o preço frente ao fechamento estimado.",
  kicker: "API",
  title: "A verificação, dentro do seu próprio produto",
  lead: "A verificação que o tadashi.app faz numa ação tokenizada, como dados: se uma carteira comum consegue comprar este token, o que o emissor pode fazer com ele e a distância entre o preço e o fechamento estimado. Para carteiras, bots, trackers e apps que mostram tokens de ações na Solana.",
  cta: { href: "/developers#key", label: "Pegar uma chave grátis" },
  sections: [
    {
      id: "what",
      title: "O que uma chamada responde",
      body: ["Quem vai comprar uma ação tokenizada tem três perguntas. Uma chamada responde a elas para todos os tokens de uma ação, com os números e com frases prontas para mostrar."],
      items: [
        { term: "Uma carteira comum consegue comprar?", body: "Alguns tokens só funcionam em carteiras que o emissor aprovou, e uma compra de qualquer outra carteira falha. Outros estão com as transferências pausadas. A API diz quais podem ser comprados agora e por que os outros não." },
        { term: "O que o emissor pode fazer?", body: "Congelar os tokens, pausar as transferências ou tirá-los de uma carteira. O Tadashi lê isso nas regras do próprio token na Solana." },
        { term: "Quanto custa para este valor?", body: "Uma cotação real para os dólares que você envia, por ação, comparada com o fechamento estimado da ação." },
      ],
      note: "Hoje o Tadashi cobre {stocks} ações e {tokens} tokens. A API lista todos.",
    },
    {
      id: "start",
      title: "Sua primeira chamada",
      body: ["Envie sua chave no cabeçalho Authorization. Chame a API a partir do seu servidor, nunca de um navegador nem do código de um app: quem vê a chave pode usá-la."],
      code: CODE_FIRST,
      note: "As respostas são JSON. Os horários estão em ISO 8601, em UTC. Os valores em dinheiro estão em dólares americanos.",
    },
    {
      id: "check",
      title: "Verificar uma ação",
      body: ["GET /api/v1/check recebe uma ação e um valor. Ele retorna todos os tokens dessa ação: se podem ser comprados, o que o emissor pode fazer, uma cotação para esse valor e a resposta em palavras."],
      list: [
        "ticker (obrigatório): a ação, por exemplo NVDA ou TSLA.",
        "amount: dólares usados na compra, de 2 a 100,000. Padrão 500. O preço depende dele, porque uma compra maior move mais o preço.",
        "lang: en, es, pt ou ja, o idioma das frases em answer. Padrão en.",
      ],
      code: CODE_CHECK,
      note: "Uma verificação da mesma ação com o mesmo valor é reaproveitada por até 30 segundos. cached diz quando isso aconteceu, e asOf diz quando a verificação foi calculada.",
    },
    {
      id: "read",
      title: "Como ler a resposta",
      items: [
        { term: "canBuy e reason", body: "canBuy é true quando uma carteira comum consegue comprar o token agora, com esse valor. Quando é false, reason diz o motivo: issuer-approval (só carteiras que o emissor aprovou), paused (pausado) ou no-route (a Jupiter não encontra um jeito de comprar). Dois motivos querem dizer que o Tadashi não conseguiu descobrir, e não dizem nada sobre o token: rules-unread e quote-unavailable. Mostre esses como \"tente de novo\", nunca como um não." },
        { term: "issuerCan", body: "freeze (congelar), pause (pausar) e moveOutOfWallet (tirar da carteira), cada um true ou false. É null quando as regras do token não puderam ser lidas. Null nunca quer dizer que o emissor não pode fazer nada." },
        { term: "tracks", body: "Quanto da ação real um token representa. sharesPerToken é 1: cada emissor que o Tadashi cobre cria o token para acompanhar uma ação. balanceMultiplier é lido no mint: os emissores o aumentam com o tempo quando reinvestem dividendos ou aplicam outros ajustes, como desdobramentos (splits), então 1.0028 quer dizer que os saldos foram ajustados em +0.28% desde o lançamento do token. Não é o que um detentor recebeu. É null quando o token não tem esse multiplicador." },
        { term: "quote", body: "O que a Jupiter cota para esse valor: as ações que você receberia, o custo por ação, quanto a compra move o preço e a rota. A taxa da própria Jupiter já está no preço. A taxa de compra do Tadashi não: o tadashi.app soma {fee} quando alguém compra por lá, então a página mostra um preço um pouco mais alto que a API." },
        { term: "estimatedClose e gapVsEstimatedClosePct", body: "O fechamento estimado é um número do próprio Tadashi: a mediana do preço dos tokens da ação na amostra que o Tadashi coleta quando a bolsa dos EUA fecha. A diferença (gap) é o custo por ação cotado comparado com ele, em porcentagem. Com a bolsa dos EUA fechada, a diferença é o que você paga acima ou abaixo do último fechamento. Com ela aberta, a maior parte da diferença é a ação se movendo durante o dia. market diz qual dos dois casos vale." },
        { term: "flags", body: "As verificações de dados do próprio Tadashi sobre um token. peers: 5% ou mais de distância dos outros tokens da ação. thin: a compra move o preço 1% ou mais. far: 5% ou mais de distância do fechamento estimado com a bolsa dos EUA aberta. Uma lista vazia quer dizer que nenhuma se aplicou." },
        { term: "answer", body: "As mesmas frases que o tadashi.app mostra: um veredito e os três fatos. Elas dizem fatos e nunca indicam um token para comprar. Você pode mostrá-las como estão." },
      ],
    },
    {
      id: "tokens",
      title: "Listar os tokens e as regras deles",
      body: ["GET /api/v1/tokens retorna todos os tokens que o Tadashi cobre, com quem pode tê-los e o que o emissor pode fazer. Adicione ?ticker=TSLA para uma só ação, ou peça um token com GET /api/v1/tokens/{mint}. Não traz preços nem cotações, então responde rápido: use para identificar os tokens numa lista."],
      code: CODE_TOKENS,
      note: "access é open (qualquer carteira pode ter), issuer-approval (só carteiras que o emissor aprovou), paused (pausado) ou unknown (as regras não puderam ser lidas agora).",
    },
    {
      id: "wallet",
      title: "Verificar o que uma carteira tem",
      body: [
        "GET /api/v1/wallet/{address} retorna os tokens de ações que um endereço da Solana tem: quantos, quanto valem pelo preço da Jupiter e o que o emissor pode fazer com cada um.",
        "Ele lê dados públicos. Ninguém conecta uma carteira nem assina nada.",
      ],
      code: CODE_WALLET,
    },
    {
      id: "changes",
      title: "O que mudou nas regras",
      body: [
        "O Tadashi lê as regras de cada token na Solana a cada hora e guarda o que mudou. GET /api/v1/changes retorna essas mudanças, das mais novas para as mais antigas: transferências pausadas, novos detentores congelados, o emissor ganhando ou perdendo um poder (congelar, tirar de qualquer carteira, pausar), um transfer hook ligado ou desligado, e ajustes de saldo.",
        "Filtre com ?ticker=NVDA ou ?mint=, e com ?since= (por padrão, os últimos 30 dias). Um token cujas regras não puderam ser lidas nunca aparece como mudança.",
      ],
      code: CODE_CHANGES,
      note: "Use para avisar os seus usuários quando algo mudou num token que eles têm.",
    },
    {
      id: "webhook",
      title: "Webhook: saiba das mudanças na hora",
      body: [
        "Com Starter ou Pro, faça PUT /api/v1/webhook com um endereço https. Quando a leitura de cada hora vê uma mudança nas regras de um token coberto, o Tadashi manda um POST para esse endereço com as mudanças, no mesmo formato de /api/v1/changes: {\"event\": \"rules.changed\", \"at\", \"count\", \"changes\"}.",
        "Cada POST traz x-tadashi-signature: sha256= e o HMAC-SHA256 do corpo bruto feito com o seu segredo. Confira antes de confiar no corpo. O segredo aparece uma vez, quando você define o endereço; definir de novo cria um novo.",
        "POST /api/v1/webhook manda um evento de teste, GET mostra o endereço e a última entrega, DELETE remove. Há uma tentativa por mudança, sem novas tentativas: se o seu servidor estava fora do ar, GET /api/v1/changes?since= coloca você em dia. Nada disso conta como chamada.",
      ],
      code: CODE_WEBHOOK,
      note: "Só chamamos endereços https em nomes de domínio públicos.",
    },
    {
      id: "usage",
      title: "Limites e uso",
      body: ["Toda resposta traz os seus limites nos cabeçalhos. GET /api/v1/usage mostra as chamadas que você fez neste mês e em cada dia, e pedir isso não conta como chamada."],
      list: [
        "x-ratelimit-limit e x-ratelimit-remaining: chamadas por minuto.",
        "x-quota-limit e x-quota-remaining: chamadas neste mês.",
        "x-quota-reset: quando o mês recomeça. Os meses são meses do calendário, em UTC.",
      ],
      code: CODE_USAGE,
      note: "Uma chamada que o Tadashi não conseguiu responder (um erro 502 ou 503) não é contada.",
    },
    {
      id: "errors",
      title: "Erros",
      body: ["Um erro é um JSON com um código e uma mensagem."],
      code: CODE_ERROR,
      list: [
        "400 invalid-request: algo no pedido está errado. A mensagem diz o quê.",
        "401 unauthorized: sem chave, ou uma chave que o Tadashi não conhece.",
        "402 payment-required: sem chave e sem pagamento, ou um pagamento que não foi aceito. A mensagem diz por quê.",
        "403 key-disabled: a chave foi desligada.",
        "404 not-covered: uma ação ou um token que o Tadashi não cobre.",
        "429 rate-limited: você passou das suas chamadas por minuto. 429 quota-exceeded: as chamadas do mês acabaram. O cabeçalho retry-after diz quantos segundos esperar.",
        "502 upstream-unavailable: a Solana ou a Jupiter não respondeu. 503 busy: verificações novas demais ao mesmo tempo. Espere alguns segundos e tente de novo.",
      ],
    },
    {
      id: "plans",
      title: "Planos",
      body: ["Uma chamada é um pedido a qualquer endpoint. Todos os planos recebem os mesmos dados."],
      items: [
        { term: "Trial · grátis", body: "{trial.month} chamadas por mês, {trial.minute} por minuto. Para testar a API e montar a sua integração." },
        { term: "Starter · {starter.price} por mês", body: "{starter.month} chamadas por mês, {starter.minute} por minuto." },
        { term: "Pro · {pro.price} por mês", body: "{pro.month} chamadas por mês, {pro.minute} por minuto." },
      ],
      note: "Precisa de mais que o Pro? Escreva para nós.",
    },
    {
      id: "key",
      title: "Como conseguir uma chave",
      body: [
        "Conecte a sua carteira abaixo e assine uma mensagem: a sua chave Trial aparece na hora. Por código, POST /api/v1/keys faz o mesmo com a assinatura de uma carteira, então um agente de IA com carteira pode pegar a dele.",
        "Um plano pago começa quando você paga por ele. A próxima seção explica como.",
        "Uma chave é só sua. Mantenha-a em sigilo. Se você a perder ou ela vazar, troque-a aqui com a mesma carteira: a antiga deixa de funcionar.",
      ],
      link: { href: ASK_KEY, label: CONTACT_EMAIL },
    },
    {
      id: "pay",
      title: "Como pagar um plano",
      body: ["Os planos são pagos em USDC na Solana, direto para a carteira de tesouraria do Tadashi. Um pagamento no valor do plano o ativa por 30 dias. Não há cartão nem assinatura: nada é renovado sozinho."],
      list: [
        "Pergunte como pagar: GET /api/v1/billing retorna o endereço, a sua referência de pagamento e um link Solana Pay para cada plano.",
        "Pague. Uma carteira que lê links Solana Pay (Phantom ou Solflare, por exemplo) abre o link ou o lê como QR code. Pelo código, envie o USDC com a referência adicionada à transferência como conta somente leitura. A referência é o que liga o pagamento à sua chave.",
        "Confirme: POST /api/v1/billing/confirm com o plano que você pagou. O Tadashi lê o pagamento na Solana e ativa o plano. Pagar o dobro do valor paga 60 dias.",
      ],
      code: CODE_PAY,
      note: "Quando o tempo pago termina, a chave volta aos limites do Trial até o próximo pagamento. Um pagamento na Solana não pode ser revertido: se algo deu errado com o seu, ou se você pagou sem a referência, escreva para nós com a assinatura da transação.",
    },
    {
      id: "per-call",
      title: "Pagar por chamada, sem chave",
      body: ["Sem conta, sem chave e sem plano: um programa com uma carteira Solana pode pagar cada chamada sozinho, {call.price} em USDC. Usa x402, um padrão aberto para pagar por HTTP, então um cliente que já o entende funciona sem mudanças."],
      list: [
        "Peça sem chave. A resposta é 402 e o cabeçalho PAYMENT-REQUIRED diz o preço e onde se paga.",
        "Assine a transferência de USDC e envie a mesma requisição com o cabeçalho PAYMENT-SIGNATURE. As bibliotecas oficiais do x402 fazem os dois passos por você.",
        "Você recebe os dados, e o cabeçalho PAYMENT-RESPONSE traz a transação na Solana. A taxa da rede não é paga por você.",
      ],
      code: CODE_X402,
      note: "Funciona para verificações, tokens, carteiras e mudanças, e para as ferramentas do servidor MCP. Se o Tadashi não puder responder, nada é cobrado. Se a conexão cair, a mesma requisição com o mesmo pagamento recebe a mesma resposta por 10 minutos, sem pagar de novo.",
    },
    {
      id: "pages",
      title: "Programas que leem as páginas",
      body: ["Ler as páginas é grátis, também para programas, até {free.program} páginas por dia. Depois, a página responde 402 com o preço da mesma verificação em forma de dados."],
      list: [
        "Pague {call.price} no próprio endereço da página com x402 e receba o que a API responde, lido naquele momento.",
        "Envie a sua chave da API para esse mesmo endereço e conta como uma chamada do seu plano.",
        "Ou espere: as páginas grátis recomeçam todos os dias às 00:00 UTC. Ninguém fica bloqueado para sempre.",
      ],
      note: "Pessoas, buscadores e assistentes de IA que apontam para a página não pagam. Esta documentação é sempre grátis. Uma pessoa numa conexão muito usada pode ver um botão Continuar uma vez por dia.",
    },
    {
      id: "not",
      title: "O que a API não é",
      list: [
        "Não é recomendação de investimento. Ela informa fatos lidos num momento e nunca diz o que comprar.",
        "Não é um feed de preços. Uma cotação vale para um valor num momento, e muda.",
        "Ela não compra nem vende, e nunca toca nos fundos de ninguém.",
        "Ela não diz o que um token dá a quem o tem. Isso está nos termos de cada emissor.",
        "Por enquanto, ela não tem compromisso de disponibilidade. Quando a Solana ou a Jupiter não respondem, a API avisa em vez de adivinhar.",
      ],
      link: { href: "/terms", label: "Termos de uso" },
    },
    {
      id: "machines",
      title: "Para máquinas",
      body: ["A API inteira está descrita em OpenAPI 3.1, então um gerador de código ou um agente pode lê-la sem esta página."],
      link: { href: OPENAPI_URL, label: "openapi.json" },
    },
  ],
};

export const PT_DOCS: Record<DocSlug, Doc> = { how, contact, terms, developers };
