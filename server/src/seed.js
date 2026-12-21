import './env.js';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { db } from './db.js';

const storeSeed = [
  { name: 'Burger Prime', slug: 'burger-prime', category: 'Hambúrgueres', description: 'Smash burgers artesanais feitos na hora, com batatas crocantes.', unit: 'Loja 12', floor: 'Térreo', emoji: '🍔', color: '#ff6b35', image_url: '/uploads/seed/stores/burger-prime.jpg' },
  { name: 'Sabor & Arte', slug: 'sabor-arte', category: 'Restaurante', description: 'Massas frescas e pratos da chef com uma pitada de criatividade.', unit: 'Loja 205', floor: '1º andar', emoji: '🍝', color: '#7c3aed', image_url: '/uploads/seed/stores/sabor-arte.jpg' },
  { name: 'Doce Encontro', slug: 'doce-encontro', category: 'Doces e bolos', description: 'Bolos, brigadeiros e sobremesas para adoçar a sua ida ao shopping.', unit: 'Loja 310', floor: '2º andar', emoji: '🍰', color: '#ec4899', image_url: '/uploads/seed/stores/doce-encontro.jpg' },
  { name: 'TechZone', slug: 'techzone', category: 'Eletrônicos', description: 'Acessórios, fones e gadgets com garantia e retirada rápida.', unit: 'Loja 04', floor: 'Térreo', emoji: '🎧', color: '#0ea5e9', image_url: '/uploads/seed/stores/techzone.jpg' },
  { name: 'Verde Vida', slug: 'verde-vida', category: 'Saúde e bem-estar', description: 'Saladas, bowls e sucos naturais para uma pausa leve.', unit: 'Loja 118', floor: '1º andar', emoji: '🥗', color: '#22c55e', image_url: '/uploads/seed/stores/verde-vida.jpg' },
  { name: 'Café Central', slug: 'cafe-central', category: 'Café', description: 'Café especial, pães de queijo e doces para acompanhar.', unit: 'Praça de Alimentação', floor: 'Térreo', emoji: '☕', color: '#a16207', image_url: '/uploads/seed/stores/cafe-central.jpg' },
];

const productSeed = {
  'burger-prime': [
    { name: 'Smash Duplo', description: 'Dois smash burgers, cheddar, cebola caramelizada e molho da casa no pão brioche.', price: 34.9, category: 'Hambúrgueres', emoji: '🍔', stock: 40, preparation_minutes: 15, image_url: '/uploads/seed/products/burger-prime/smash-duplo.jpg' },
    { name: 'Smash Triplo', description: 'Três smash burgers, triplo cheddar e molho especial.', price: 42.9, category: 'Hambúrgueres', emoji: '🍔', stock: 25, preparation_minutes: 18, image_url: '/uploads/seed/products/burger-prime/smash-triplo.jpg' },
    { name: 'Batata Crocante Grande', description: 'Porção generosa de batatas com sal e alecrim.', price: 18.9, category: 'Acompanhamentos', emoji: '🍟', stock: 60, preparation_minutes: 8, image_url: '/uploads/seed/products/burger-prime/batata-crocante.jpg' },
    { name: 'Refrigerante Lata 350ml', description: 'Gelado, à sua escolha.', price: 7.5, category: 'Bebidas', emoji: '🥤', stock: 100, preparation_minutes: 2, image_url: '/uploads/seed/products/burger-prime/refrigerante-lata.jpg' },
    { name: 'Combo Casal', description: '2 smash simples + batata grande + 2 refrigerantes.', price: 69.9, category: 'Combos', emoji: '🍱', stock: 15, preparation_minutes: 20, image_url: '/uploads/seed/products/burger-prime/combo-casal.jpg' },
  ],
  'sabor-arte': [
    { name: 'Fettuccine ao Pesto', description: 'Massa fresca com pesto de manjericão, parmesão e pinoli.', price: 46.9, category: 'Massas', emoji: '🍝', stock: 30, preparation_minutes: 20, image_url: '/uploads/seed/products/sabor-arte/fettuccine-pesto.jpg' },
    { name: 'Lasanha da Chef', description: 'Camadas de massa, ragu de carne e molho bechamel gratinado.', price: 49.9, category: 'Massas', emoji: '🧀', stock: 20, preparation_minutes: 25, image_url: '/uploads/seed/products/sabor-arte/lasanha-da-chef.jpg' },
    { name: 'Risoto de Cogumelos', description: 'Arborio cremoso com cogumelos frescos e parmesão.', price: 44.9, category: 'Pratos', emoji: '🍄', stock: 18, preparation_minutes: 22, image_url: '/uploads/seed/products/sabor-arte/risoto-cogumelos.jpg' },
    { name: 'Tiramisù', description: 'Sobremesa clássica preparada diariamente.', price: 19.9, category: 'Sobremesas', emoji: '🍮', stock: 24, preparation_minutes: 5, image_url: '/uploads/seed/products/sabor-arte/tiramisu.jpg' },
  ],
  'doce-encontro': [
    { name: 'Bolo de Chocolate Fatiado', description: 'Massa fofinha com cobertura de ganache.', price: 16.9, category: 'Bolos', emoji: '🍰', stock: 30, preparation_minutes: 3, image_url: '/uploads/seed/products/doce-encontro/bolo-chocolate.jpg' },
    { name: 'Brigadeiro Gourmet (6 un.)', description: 'Brigadeiro cremoso com chocolate belga.', price: 21.9, category: 'Doces', emoji: '🍫', stock: 40, preparation_minutes: 5, image_url: '/uploads/seed/products/doce-encontro/brigadeiro-gourmet.jpg' },
    { name: 'Cheesecake de Frutas', description: 'Cheesecake com calda de frutas vermelhas.', price: 22.9, category: 'Sobremesas', emoji: '🍓', stock: 18, preparation_minutes: 5, image_url: '/uploads/seed/products/doce-encontro/cheesecake-frutas.jpg' },
    { name: 'Bolo Personalizado Pequeno', description: 'Bolo para 8 pessoas com mensagem personalizada. Reserve com antecedência.', price: 89.9, category: 'Bolos', emoji: '🎂', stock: 8, preparation_minutes: 1440, image_url: '/uploads/seed/products/doce-encontro/bolo-personalizado.jpg' },
  ],
  'techzone': [
    { name: 'Fone Bluetooth Pro', description: 'Fone over-ear com cancelamento de ruído e 30h de bateria.', price: 399.9, category: 'Áudio', emoji: '🎧', stock: 12, preparation_minutes: 5, image_url: '/uploads/seed/products/techzone/fone-bluetooth-pro.jpg' },
    { name: 'Carregador Rápido 65W', description: 'Carregador GaN com 3 portas para celular e notebook.', price: 149.9, category: 'Acessórios', emoji: '🔌', stock: 30, preparation_minutes: 3, image_url: '/uploads/seed/products/techzone/carregador-rapido.jpg' },
    { name: 'Power Bank 20.000mAh', description: 'Bateria portátil com carregamento rápido.', price: 189.9, category: 'Acessórios', emoji: '🔋', stock: 22, preparation_minutes: 3, image_url: '/uploads/seed/products/techzone/power-bank.jpg' },
    { name: 'Smartwatch Fit', description: 'Monitor de frequência cardíaca, passos e sono.', price: 459.9, category: 'Wearables', emoji: '⌚', stock: 9, preparation_minutes: 5, image_url: '/uploads/seed/products/techzone/smartwatch-fit.jpg' },
  ],
  'verde-vida': [
    { name: 'Bowl Mediterrâneo', description: 'Quinoa, grão-de-bico, pepino, tomate e molho de tahine.', price: 32.9, category: 'Bowls', emoji: '🥙', stock: 25, preparation_minutes: 10, image_url: '/uploads/seed/products/verde-vida/bowl-mediterraneo.jpg' },
    { name: 'Salada Caesar', description: 'Alface romana, frango grelhado, parmesão e croutons.', price: 29.9, category: 'Saladas', emoji: '🥗', stock: 25, preparation_minutes: 10, image_url: '/uploads/seed/products/verde-vida/salada-caesar.jpg' },
    { name: 'Suco Detox', description: 'Couve, maçã, gengibre e limão.', price: 14.9, category: 'Bebidas', emoji: '🥤', stock: 50, preparation_minutes: 5, image_url: '/uploads/seed/products/verde-vida/suco-detox.jpg' },
    { name: 'Wrap de Frango', description: 'Frango grelhado, vegetais e molho de iogurte.', price: 27.9, category: 'Snacks', emoji: '🌯', stock: 20, preparation_minutes: 8, image_url: '/uploads/seed/products/verde-vida/wrap-frango.jpg' },
  ],
  'cafe-central': [
    { name: 'Café Espresso', description: 'Grãos especiais torrados na semana.', price: 8.9, category: 'Cafés', emoji: '☕', stock: 100, preparation_minutes: 3, image_url: '/uploads/seed/products/cafe-central/cafe-espresso.jpg' },
    { name: 'Cappuccino Grande', description: 'Espresso com leite cremoso e arte.', price: 14.9, category: 'Cafés', emoji: '☕', stock: 80, preparation_minutes: 5, image_url: '/uploads/seed/products/cafe-central/cappuccino-grande.jpg' },
    { name: 'Pão de Queijo (4 un.)', description: 'Quentinho, feito diariamente.', price: 12.9, category: 'Snacks', emoji: '🧀', stock: 60, preparation_minutes: 4, image_url: '/uploads/seed/products/cafe-central/pao-de-queijo.jpg' },
    { name: 'Croissant de Chocolate', description: 'Massa folhada com chocolate.', price: 13.9, category: 'Snacks', emoji: '🥐', stock: 35, preparation_minutes: 3, image_url: '/uploads/seed/products/cafe-central/croissant-chocolate.jpg' },
  ],
};

const deliveryPointsSeed = [
  { name: 'Recepção Principal', floor: 'Térreo', description: 'Balcão de informações, ao lado da entrada principal.', emoji: '🛎️' },
  { name: 'Praça de Alimentação', floor: '1º andar', description: 'Quiosque central, próximo ao elevador.', emoji: '🍽️' },
  { name: 'Guarda-Volumes', floor: '2º andar', description: 'Ao lado da livraria, junto ao corredor verde.', emoji: '🧳' },
  { name: 'Estacionamento Piso 1', floor: 'Subsolo', description: 'Portaria do estacionamento, na saída para a rua.', emoji: '🅿️' },
  { name: 'Quiosque de Encontros', floor: 'Térreo', description: 'Ponto de encontro em frente à fonte central.', emoji: '📍' },
];

const paymentMethodsSeed = [
  { name: 'Pix', kind: 'pix', description: 'Pagamento instantâneo por QR Code ou chave Pix.', emoji: '⚡' },
  { name: 'Cartão de crédito', kind: 'credit', description: 'Cartão de crédito online (Mercado Pago) ou na loja.', emoji: '💳' },
  { name: 'Cartão de débito', kind: 'debit', description: 'Cartão de débito online (Mercado Pago) ou na loja.', emoji: '💳' },
  { name: 'Dinheiro', kind: 'cash', description: 'Pagamento em espécie na retirada ou na entrega.', emoji: '💵' },
  { name: 'Vale-presente', kind: 'voucher', description: 'Voucher válido na loja participante.', emoji: '🎟️' },
];

const usersSeed = [
  { name: 'Admin Shopping', email: 'admin@vitrine.com', password: 'admin123', role: 'admin', store_id: null },
  { name: 'Burger Prime', email: 'burger@vitrine.com', password: 'loja123', role: 'admin', store_id: 1 },
  { name: 'Café Central', email: 'cafe@vitrine.com', password: 'loja123', role: 'admin', store_id: 6 },
  { name: 'Maria Cliente', email: 'cliente@vitrine.com', password: 'cliente123', role: 'customer', store_id: null },
];

export function seed() {
  const hasStores = db.prepare('SELECT COUNT(*) AS count FROM stores').get().count > 0;
  const hasPoints = db.prepare('SELECT COUNT(*) AS count FROM delivery_points').get().count > 0;
  const hasMethods = db.prepare('SELECT COUNT(*) AS count FROM payment_methods').get().count > 0;
  const isProduction = process.env.NODE_ENV === 'production';
  // Em produção os dados de demonstração (lojas e senhas conhecidas) só entram com SEED_DEMO=true.
  const withDemo = process.env.SEED_DEMO === 'true' || (!isProduction && process.env.SEED_DEMO !== 'false');

  const insertStore = db.prepare(`
    INSERT INTO stores (name, slug, category, description, unit, floor, emoji, color, image_url)
    VALUES (@name, @slug, @category, @description, @unit, @floor, @emoji, @color, @image_url)
  `);
  const insertProduct = db.prepare(`
    INSERT INTO products (store_id, name, description, price, category, emoji, image_url, stock, preparation_minutes)
    VALUES (@store_id, @name, @description, @price, @category, @emoji, @image_url, @stock, @preparation_minutes)
  `);
  const insertPoint = db.prepare(`
    INSERT INTO delivery_points (name, floor, description, emoji)
    VALUES (@name, @floor, @description, @emoji)
  `);
  const insertPaymentMethod = db.prepare(`
    INSERT INTO payment_methods (name, kind, description, emoji)
    VALUES (@name, @kind, @description, @emoji)
  `);
  const insertStorePaymentMethod = db.prepare(`
    INSERT INTO store_payment_methods (store_id, payment_method_id) VALUES (?, ?)
  `);
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, store_id)
    VALUES (@name, @email, @password_hash, @role, @store_id)
  `);

  let createdDemo = false;
  let createdAdmin = false;

  db.transaction(() => {
    if (!hasPoints) {
      for (const point of deliveryPointsSeed) insertPoint.run(point);
    }

    if (!hasMethods) {
      for (const method of paymentMethodsSeed) insertPaymentMethod.run(method);
    }
    const methodIds = db.prepare('SELECT id FROM payment_methods WHERE active = 1').all().map((row) => row.id);

    if (!hasStores && withDemo) {
      const ids = {};
      for (const store of storeSeed) {
        const result = insertStore.run(store);
        ids[store.slug] = Number(result.lastInsertRowid);
      }

      for (const [slug, products] of Object.entries(productSeed)) {
        for (const product of products) {
          insertProduct.run({ ...product, store_id: ids[slug] });
        }
      }

      for (const storeId of Object.values(ids)) {
        for (const methodId of methodIds) insertStorePaymentMethod.run(storeId, methodId);
      }

      for (const user of usersSeed) {
        insertUser.run({
          name: user.name,
          email: user.email,
          password_hash: bcrypt.hashSync(user.password, 10),
          role: user.role,
          store_id: user.store_id,
        });
      }
      createdDemo = true;
    }

    // Garante um administrador da plataforma:
    // - produção normal (sem demo): cria o primeiro admin se ainda não houver nenhum;
    // - demonstração em produção (plano grátis): além das contas demo, cria o admin definido em ADMIN_EMAIL.
    const customAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const needsCustomAdmin = isProduction && withDemo && customAdminEmail
      && !db.prepare('SELECT id FROM users WHERE email = ?').get(customAdminEmail);
    if (!withDemo || needsCustomAdmin) {
      const admin = needsCustomAdmin ? null : db.prepare("SELECT id FROM users WHERE role = 'admin' AND store_id IS NULL").get();
      if (!admin) {
        const email = customAdminEmail || 'admin@vitrine.com';
        const generated = !process.env.ADMIN_PASSWORD;
        const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
        insertUser.run({
          name: (process.env.ADMIN_NAME || 'Administrador').trim() || 'Administrador',
          email,
          password_hash: bcrypt.hashSync(password, 10),
          role: 'admin',
          store_id: null,
        });
        createdAdmin = true;
        if (generated) {
          console.log(`Administrador da plataforma criado: ${email} / senha inicial: ${password}`);
          console.log('Guarde esta senha e defina ADMIN_EMAIL e ADMIN_PASSWORD no ambiente para escolher outras credenciais.');
        } else {
          console.log(`Administrador da plataforma criado: ${email} (senha definida por ADMIN_PASSWORD).`);
        }
      }
    }
  })();

  if (createdDemo) {
    console.log('Seed concluído: lojas de demonstração com fotos, produtos, pontos de entrega, formas de pagamento e usuários.');
  } else if (hasStores || createdAdmin) {
    console.log('Banco já populado. Seed de demonstração ignorado.');
  } else {
    console.log('Seed concluído: pontos de entrega, formas de pagamento e administrador da plataforma.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed();
}
