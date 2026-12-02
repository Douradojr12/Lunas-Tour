/* Dados iniciais da D&D Black: configurações padrão e produtos de demonstração.
   Usado pelo servidor na primeira execução e pelo modo demonstração do navegador. */
(function (root, factory) {
  const seed = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = seed;
  else root.DDSeed = seed;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const settings = {
    storeName: 'D&D Black',
    tagline: 'Streetwear & sneakers premium',
    heroTitle: 'Vista o que poucos têm.',
    heroText: 'Tênis e roupas selecionados a dedo, com entrega para todo o Brasil e preço de quem compra direto da fonte.',
    announcement: 'FRETE GRÁTIS acima de R$ 499 • 5% OFF no Pix • Parcele em até 12x',
    whatsapp: '5511999999999',
    instagram: 'ddblack',
    email: 'contato@ddblack.com.br',
    freeShippingAbove: 499,
    shipping: [
      { id: 'padrao', name: 'Envio padrão (internacional)', days: '15 a 25 dias úteis', price: 34.9, freeEligible: true, active: true },
      { id: 'expresso', name: 'Envio expresso', days: '8 a 14 dias úteis', price: 79.9, freeEligible: false, active: true },
      { id: 'pronta', name: 'Pronta entrega (estoque Brasil)', days: '3 a 7 dias úteis', price: 39.9, freeEligible: false, active: true },
    ],
    payment: {
      pix: { enabled: true, discount: 5, key: '', receiverName: 'D&D BLACK', city: 'SAO PAULO' },
      card: { enabled: true, maxInstallments: 12, interestFree: 3, minParcel: 30, link: '', note: 'Enviamos o link de pagamento seguro pelo WhatsApp após o pedido.' },
      whatsapp: { enabled: true, note: 'Finalize o pagamento direto com nosso atendimento.' },
    },
    pricing: { rates: { BRL: 1, CNY: 0.82, USD: 5.6 }, markup: 110, fixedAdd: 40, rounding: 'x90' },
    policies: {
      prazo: 'Trabalhamos com envio direto do fornecedor. O prazo começa a contar após a confirmação do pagamento e o código de rastreio é enviado em até 5 dias úteis.',
      troca: 'Trocas por tamanho em até 7 dias após o recebimento, com o produto sem uso e na embalagem original.',
      garantia: 'Todos os pedidos têm acompanhamento até a entrega. Se o pedido não chegar, devolvemos 100% do valor.',
    },
    faq: [
      { q: 'Quanto tempo demora para chegar?', a: 'Depende da modalidade: pronta entrega de 3 a 7 dias úteis, expresso de 8 a 14 e padrão de 15 a 25 dias úteis. Você recebe o rastreio por WhatsApp.' },
      { q: 'Como escolho o tamanho certo?', a: 'Use a numeração brasileira que você já calça. Na dúvida, chame no WhatsApp com a medida do seu pé em centímetros que a gente te ajuda.' },
      { q: 'Quais as formas de pagamento?', a: 'Pix com desconto, cartão de crédito em até 12x (link seguro) ou combinando direto pelo WhatsApp.' },
      { q: 'Posso trocar se não servir?', a: 'Sim. Você tem 7 dias após o recebimento para solicitar a troca de tamanho.' },
    ],
    integrations: { discordToken: '', discordChannelId: '' },
    importDefaults: { active: true, shipping: 'padrao' },
  };

  const P = (o) => Object.assign({
    active: true, featured: false, soldOut: false, badge: '', compareAt: 0, description: '',
    colors: [], tags: [], source: { type: 'manual' },
  }, o);

  const img = (n) => 'img/demo/' + n + '.svg';
  const day = (d) => new Date(Date.UTC(2026, 10, d)).toISOString();

  const products = [
    P({ id: 'p1', slug: 'phantom-low-onyx-gold', name: 'Phantom Low "Onyx Gold"', brand: 'D&D Black', category: 'tenis', price: 549.9, compareAt: 699.9, featured: true, badge: 'Lançamento', images: [img('phantom-low-black'), img('phantom-low-panda')], sizes: ['37', '38', '39', '40', '41', '42', '43', '44'], description: 'Cabedal em couro premium preto com detalhe em dourado, entressola em borracha vulcanizada e palmilha com espuma de alta densidade.', createdAt: day(28) }),
    P({ id: 'p2', slug: 'phantom-low-panda', name: 'Phantom Low "Panda"', brand: 'D&D Black', category: 'tenis', price: 499.9, compareAt: 599.9, featured: true, badge: 'Mais vendido', images: [img('phantom-low-panda'), img('phantom-low-black')], sizes: ['34', '35', '36', '37', '38', '39', '40', '41', '42', '43'], description: 'O clássico preto e branco que combina com tudo. Couro liso, solado costurado e acabamento impecável.', createdAt: day(20) }),
    P({ id: 'p3', slug: 'phantom-low-sand', name: 'Phantom Low "Sand Dune"', brand: 'D&D Black', category: 'tenis', price: 529.9, images: [img('phantom-low-sand')], sizes: ['36', '37', '38', '39', '40', '41', '42', '43'], description: 'Tons de areia em camurça e couro, perfeito para looks neutros.', createdAt: day(18) }),
    P({ id: 'p4', slug: 'royal-high-bred', name: 'Royal High "Bred"', brand: 'D&D Black', category: 'tenis', price: 789.9, compareAt: 949.9, featured: true, badge: 'Exclusivo', images: [img('royal-high-bred'), img('royal-high-gold')], sizes: ['38', '39', '40', '41', '42', '43', '44'], description: 'Cano alto icônico em preto e vermelho. Couro tumbled, colarinho acolchoado e solado com tração em espiga.', createdAt: day(26) }),
    P({ id: 'p5', slug: 'royal-high-black-gold', name: 'Royal High "Black & Gold"', brand: 'D&D Black', category: 'tenis', price: 849.9, featured: true, badge: 'Edição limitada', images: [img('royal-high-gold'), img('royal-high-bred')], sizes: ['39', '40', '41', '42', '43'], description: 'A assinatura da casa: preto profundo com painéis dourados e cadarço gold.', createdAt: day(29) }),
    P({ id: 'p6', slug: 'royal-high-mocha', name: 'Royal High "Mocha"', brand: 'D&D Black', category: 'tenis', price: 799.9, soldOut: true, images: [img('royal-high-mocha')], sizes: ['39', '40', '41', '42'], description: 'Marrom mocha e off-white, couro e camurça.', createdAt: day(10) }),
    P({ id: 'p7', slug: 'velocity-runner-cloud', name: 'Velocity Runner "Cloud Grey"', brand: 'D&D Black', category: 'tenis', price: 619.9, compareAt: 719.9, images: [img('velocity-runner-grey'), img('velocity-runner-onyx')], sizes: ['37', '38', '39', '40', '41', '42', '43', '44'], description: 'Runner de mesh respirável com amortecimento responsivo para o dia todo.', createdAt: day(22) }),
    P({ id: 'p8', slug: 'velocity-runner-onyx', name: 'Velocity Runner "Onyx"', brand: 'D&D Black', category: 'tenis', price: 649.9, featured: true, badge: 'Novo', images: [img('velocity-runner-onyx'), img('velocity-runner-grey')], sizes: ['38', '39', '40', '41', '42', '43', '44'], description: 'Versão all-black com detalhes refletivos dourados.', createdAt: day(30) }),
    P({ id: 'p9', slug: 'hoodie-signature-black', name: 'Hoodie Signature Black', brand: 'D&D Black', category: 'roupas', price: 359.9, compareAt: 429.9, featured: true, badge: 'Mais vendido', images: [img('hoodie-signature-black'), img('hoodie-signature-cream')], sizes: ['P', 'M', 'G', 'GG', 'XG'], description: 'Moletom 420g peluciado, caimento oversized e bordado dourado no peito.', createdAt: day(24) }),
    P({ id: 'p10', slug: 'hoodie-signature-cream', name: 'Hoodie Signature Cream', brand: 'D&D Black', category: 'roupas', price: 359.9, images: [img('hoodie-signature-cream'), img('hoodie-signature-black')], sizes: ['P', 'M', 'G', 'GG'], description: 'Mesma modelagem do Signature em tom creme com bordado gold.', createdAt: day(16) }),
    P({ id: 'p11', slug: 'tee-crown-black', name: 'Camiseta Crown Black', brand: 'D&D Black', category: 'roupas', price: 179.9, images: [img('tee-crown-black'), img('tee-crown-white')], sizes: ['P', 'M', 'G', 'GG', 'XG'], description: 'Algodão penteado 30.1, gola reforçada e estampa em silk dourado.', createdAt: day(21) }),
    P({ id: 'p12', slug: 'tee-crown-white', name: 'Camiseta Crown White', brand: 'D&D Black', category: 'roupas', price: 179.9, images: [img('tee-crown-white'), img('tee-crown-black')], sizes: ['P', 'M', 'G', 'GG'], description: 'Versão branca da Crown, com logo em dourado metalizado.', createdAt: day(12) }),
    P({ id: 'p13', slug: 'cargo-night-ops', name: 'Calça Cargo Night Ops', brand: 'D&D Black', category: 'roupas', price: 389.9, compareAt: 459.9, badge: 'Novo', images: [img('cargo-night')], sizes: ['38', '40', '42', '44', '46'], description: 'Sarja com elastano, bolsos laterais com zíper e barra ajustável.', createdAt: day(27) }),
    P({ id: 'p14', slug: 'bone-monogram', name: 'Boné Monogram', brand: 'D&D Black', category: 'acessorios', price: 149.9, images: [img('cap-monogram')], sizes: ['Único'], description: 'Dad hat em sarja com bordado 3D dourado e regulagem em metal.', createdAt: day(19) }),
    P({ id: 'p15', slug: 'shoulder-bag-onyx', name: 'Shoulder Bag Onyx', brand: 'D&D Black', category: 'acessorios', price: 229.9, images: [img('bag-shoulder')], sizes: ['Único'], description: 'Bolsa transversal em nylon resinado com placa metálica gold.', createdAt: day(14) }),
  ];
  products.forEach((p) => { p.updatedAt = p.createdAt; });

  return { settings, products };
});
