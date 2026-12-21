const BASE = process.env.API_URL || 'http://localhost:3001/api';

async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path} → ${response.status}: ${JSON.stringify(data)}`);
  return data;
}

function assert(condition, message) {
  if (!condition) throw new Error(`Falha: ${message}`);
  console.log(`✓ ${message}`);
}

async function main() {
  const health = await request('/health');
  assert(health.ok, 'API respondeu /health');

  const customer = await request('/auth/login', {
    method: 'POST',
    body: { email: 'cliente@vitrine.com', password: 'cliente123' },
  });
  assert(customer.token && customer.user.role === 'customer', 'Login do cliente');

  const stores = await request('/stores');
  assert(stores.length >= 6, `Listagem de lojas (${stores.length})`);

  const store = await request(`/stores/${stores[0].id}`);
  assert(store.products.length > 0, `Catálogo da loja ${store.name}`);

  const points = await request('/delivery-points');
  assert(points.length > 0, `Pontos de entrega (${points.length})`);

  const storeMethods = await request(`/payment-methods?storeId=${store.id}`);
  assert(storeMethods.length > 0, `Formas de pagamento aceitas pela loja (${storeMethods.length})`);

  const product = store.products.find((item) => item.stock > 1);
  const stockBefore = product.stock;

  const order = await request('/orders', {
    method: 'POST',
    token: customer.token,
    body: {
      items: [{ productId: product.id, quantity: 2, notes: 'Sem cebola' }],
      type: 'delivery',
      deliveryPointId: points[0].id,
      paymentMethodId: storeMethods[0].id,
      notes: 'Teste automatizado',
    },
  });
  assert(order.code.startsWith('VT-'), `Pedido criado: ${order.code}`);
  assert(order.total === Math.round(product.price * 2 * 100) / 100, 'Total calculado pelo servidor');
  assert(order.payment_method_name === storeMethods[0].name, 'Forma de pagamento registrada no pedido');
  assert(order.payment_status === 'pending', 'Pagamento inicia como pendente');

  const config = await request('/payments/config');
  assert(config.mode === 'mercadopago' || config.mode === 'simulation', `Modo de pagamento: ${config.mode}`);

  const staff = await request('/auth/login', {
    method: 'POST',
    body: { email: 'burger@vitrine.com', password: 'loja123' },
  });
  assert(staff.user.role === 'admin' && staff.user.store_id === store.id, 'Login do administrador da loja');

  const onlineMethod = storeMethods.find((item) => item.kind === 'pix') || storeMethods.find((item) => ['credit', 'debit'].includes(item.kind));
  if (onlineMethod) {
    const onlineOrder = await request('/orders', {
      method: 'POST',
      token: customer.token,
      body: {
        items: [{ productId: product.id, quantity: 1 }],
        type: 'reservation',
        paymentMethodId: onlineMethod.id,
      },
    });
    let onlinePayment;
    if (config.mode === 'simulation') {
      onlinePayment = await request(`/orders/${onlineOrder.id}/pay`, { method: 'POST', token: customer.token, body: {} });
      assert(onlinePayment.payment?.provider === 'simulation', 'Pagamento online criado em modo simulação');
      const confirmed = await request(`/orders/${onlineOrder.id}/payment/confirm`, { method: 'POST', token: staff.token, body: {} });
      assert(confirmed.status === 'approved', 'Loja confirma pagamento simulado');
      const paidOrder = await request(`/orders/${onlineOrder.id}`, { token: customer.token });
      assert(paidOrder.payment_status === 'paid', 'Pedido passa a pago após confirmação simulada');
    } else {
      try {
        await request(`/orders/${onlineOrder.id}/pay`, { method: 'POST', token: customer.token, body: {} });
      } catch (error) {
        assert(/Mercado Pago/i.test(error.message), 'Erro do Mercado Pago é exposto ao cliente');
      }
    }
  }

  let rejectedPayment = false;
  try {
    await request('/orders', {
      method: 'POST',
      token: customer.token,
      body: {
        items: [{ productId: product.id, quantity: 1 }],
        type: 'reservation',
        paymentMethodId: 999999,
      },
    });
  } catch {
    rejectedPayment = true;
  }
  assert(rejectedPayment, 'Forma de pagamento não aceita é rejeitada');

  const myOrders = await request('/orders/my', { token: customer.token });
  assert(myOrders.some((item) => item.id === order.id), 'Pedido aparece nos pedidos do cliente');

  const updatedProduct = await request(`/products/${product.id}`);
  const boughtQuantity = onlineMethod ? 3 : 2;
  assert(updatedProduct.stock === stockBefore - boughtQuantity, 'Estoque baixado após os pedidos');

  const storeOrders = await request(`/orders/store?storeId=${store.id}`, { token: staff.token });
  assert(storeOrders.some((item) => item.id === order.id), 'Pedido aparece no painel da loja');

  const flow = ['accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered'];
  for (const status of flow) {
    const updated = await request(`/orders/${order.id}/status`, {
      method: 'PATCH',
      token: staff.token,
      body: { status, message: `Teste: ${status}` },
    });
    assert(updated.status === status, `Transição de status → ${status}`);
  }

  const paid = await request(`/orders/${order.id}/payment`, {
    method: 'PATCH',
    token: staff.token,
    body: { status: 'paid' },
  });
  assert(paid.payment_status === 'paid', 'Loja confirma o pagamento');

  const cancelOrder = await request('/orders', {
    method: 'POST',
    token: customer.token,
    body: {
      items: [{ productId: product.id, quantity: 1 }],
      type: 'reservation',
      paymentMethodId: storeMethods[0].id,
    },
  });
  await request(`/orders/${cancelOrder.id}/payment`, {
    method: 'PATCH',
    token: staff.token,
    body: { status: 'paid' },
  });
  const refunded = await request(`/orders/${cancelOrder.id}/cancel`, {
    method: 'POST',
    token: customer.token,
    body: {},
  });
  assert(refunded.payment_status === 'refunded', 'Cancelamento reembolsa pagamento confirmado');

  const created = await request('/products', {
    method: 'POST',
    token: staff.token,
    body: {
      store_id: store.id,
      name: 'Produto de teste',
      description: 'Criado pelo smoke test',
      price: 1.99,
      category: 'Testes',
      emoji: '🧪',
      stock: 5,
      preparation_minutes: 1,
    },
  });
  assert(created.id, 'Cadastro de produto pela loja');

  await request(`/products/${created.id}`, { method: 'DELETE', token: staff.token });
  const inactive = await request(`/products/${created.id}`);
  assert(inactive.active === 0, 'Exclusão lógica do produto');

  const platform = await request('/auth/login', {
    method: 'POST',
    body: { email: 'admin@vitrine.com', password: 'admin123' },
  });
  const users = await request('/users', { token: platform.token });
  assert(users.length >= 3, `Usuários operacionais (${users.length})`);

  const newMethod = await request('/payment-methods', {
    method: 'POST',
    token: platform.token,
    body: {
      name: `Pagamento teste ${Date.now()}`,
      kind: 'other',
      description: 'Criado pelo smoke test',
      emoji: '🧪',
    },
  });
  assert(newMethod.kind === 'other' && newMethod.active, 'Cadastro de forma de pagamento');

  await request(`/stores/${store.id}/payment-methods`, {
    method: 'PUT',
    token: platform.token,
    body: { methodIds: [...storeMethods.map((item) => item.id), newMethod.id] },
  });
  const enabledMethods = await request(`/payment-methods?storeId=${store.id}`);
  assert(enabledMethods.some((item) => item.id === newMethod.id), 'Loja habilita forma de pagamento cadastrada');

  await request(`/payment-methods/${newMethod.id}`, { method: 'DELETE', token: platform.token });
  const remainingMethods = await request(`/payment-methods?storeId=${store.id}`);
  assert(!remainingMethods.some((item) => item.id === newMethod.id), 'Forma desativada sai do checkout');

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('image', new Blob([png], { type: 'image/png' }), 'produto-teste.png');
  const uploadResponse = await fetch(`${BASE}/uploads`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${staff.token}` },
    body: form,
  });
  const upload = await uploadResponse.json().catch(() => null);
  assert(uploadResponse.ok && upload.url?.startsWith('/uploads/'), 'Upload de foto de produto');

  const photoProduct = await request('/products', {
    method: 'POST',
    token: staff.token,
    body: {
      store_id: store.id,
      name: 'Produto com foto',
      description: 'Criado pelo smoke test',
      price: 9.9,
      category: 'Testes',
      emoji: '📷',
      image_url: upload.url,
      stock: 3,
      preparation_minutes: 1,
    },
  });
  assert(photoProduct.image_url === upload.url, 'Produto salvo com a foto enviada');
  await request(`/products/${photoProduct.id}`, { method: 'DELETE', token: staff.token });

  const newAdmin = await request('/users', {
    method: 'POST',
    token: platform.token,
    body: {
      name: 'Admin Teste',
      email: `admin.teste.${Date.now()}@vitrine.com`,
      password: 'teste123',
      role: 'admin',
      store_id: null,
    },
  });
  assert(newAdmin.role === 'admin' && !newAdmin.store_id, 'Cadastro de administrador da plataforma');
  await request(`/users/${newAdmin.id}`, { method: 'DELETE', token: platform.token });

  const suffix = Date.now();
  const newCustomer = await request('/users', {
    method: 'POST',
    token: platform.token,
    body: {
      name: 'Cliente Teste',
      email: `cliente.teste.${suffix}@vitrine.com`,
      password: 'teste123',
      role: 'customer',
      store_id: null,
    },
  });
  assert(newCustomer.role === 'customer' && !newCustomer.store_id, 'Cadastro de cliente pela área administrativa');

  const publicList = await request('/users?role=customer', { token: platform.token });
  assert(publicList.every((item) => item.role === 'customer'), 'Listagem do público filtrada');

  // Cadastro autônomo de lojista (self-service)
  const storeSuffix = Date.now();
  const ownerEmail = `lojista.${storeSuffix}@vitrine.com`;
  const registered = await request('/auth/register-store', {
    method: 'POST',
    body: {
      ownerName: 'Lojista Teste',
      email: ownerEmail,
      password: 'teste123',
      storeName: `Loja Teste ${storeSuffix}`,
      category: 'Testes',
      description: 'Loja criada pelo smoke test',
      unit: 'Loja 999',
      floor: '2º andar',
      emoji: '🧪',
      color: '#ff6b35',
    },
  });
  assert(registered.user.role === 'admin' && registered.user.store_id === registered.store.id, 'Cadastro autônomo de lojista cria loja e administrador');
  const newStoreMethods = await request(`/payment-methods?storeId=${registered.store.id}`);
  assert(newStoreMethods.length > 0, 'Nova loja já aceita as formas de pagamento ativas');
  const ownerLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: ownerEmail, password: 'teste123' },
  });
  assert(ownerLogin.user.store_id === registered.store.id, 'Login do lojista recém-cadastrado');
  const ownerProduct = await request('/products', {
    method: 'POST',
    token: registered.token,
    body: {
      store_id: registered.store.id,
      name: 'Produto da nova loja',
      description: 'Criado pelo smoke test',
      price: 12.5,
      category: 'Testes',
      emoji: '🧪',
      stock: 5,
      preparation_minutes: 5,
    },
  });
  assert(ownerProduct.store_id === registered.store.id, 'Lojista cadastra produto na própria loja');
  const patchedStore = await request(`/stores/${registered.store.id}`, {
    method: 'PATCH',
    token: registered.token,
    body: { description: 'Loja atualizada pelo lojista' },
  });
  assert(patchedStore.description === 'Loja atualizada pelo lojista', 'Lojista edita os dados da própria loja');
  await request(`/stores/${registered.store.id}`, { method: 'DELETE', token: platform.token });
  let storeRemoved = false;
  try { await request(`/stores/${registered.store.id}`); } catch { storeRemoved = true; }
  assert(storeRemoved, 'Loja de teste removida pelo administrador da plataforma');

  console.log('\nTodos os testes passaram.');
}

main().catch((error) => {
  console.error(`\n${error.message}`);
  process.exit(1);
});
