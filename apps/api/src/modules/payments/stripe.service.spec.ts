import { StripeService } from './stripe.service';

// ===================================================================
// StripeService — checkout EMBUTIDO (pagamento dentro da plataforma)
// vs. fallback hospedado (redirect). O segredo sk_ nunca sai do
// servidor; a chave pública pk_ é exposta por endpoint público.
// ===================================================================

function makeStripeService(publishableKey: string | null) {
  const config = {
    get: jest.fn((key: string) =>
      key === 'stripePublishableKey' ? (publishableKey ?? '') : 'sk_test_fake_123',
    ),
  };
  const svc = new StripeService(config as any);
  const create = jest.fn();
  (svc as any).stripe = { checkout: { sessions: { create } } };
  return { svc, create };
}

const BASE = {
  planName: 'PRO',
  planSlug: 'pro',
  stripePriceId: null,
  monthlyPrice: 129,
  yearlyTotal: 1290,
  billingCycle: 'MONTHLY' as const,
  companyId: 'company-1',
  userEmail: 'cliente@empresa.com',
  successUrl: 'https://nutriguards.com.br/subscriptions',
  cancelUrl: 'https://nutriguards.com.br/checkout-cancelado',
};

describe('StripeService: createCheckoutSession', () => {
  it('com chave pública configurada → sessão EMBUTIDA (ui_mode embedded, return_url, sem success/cancel)', async () => {
    const { svc, create } = makeStripeService('pk_test_public_abc');
    create.mockResolvedValue({ id: 'cs_1', url: null, client_secret: 'cs_secret_1' });

    const result = await svc.createCheckoutSession(BASE);

    const params = create.mock.calls[0][0];
    expect(params.ui_mode).toBe('embedded');
    expect(params.return_url).toBe(BASE.successUrl);
    expect(params.success_url).toBeUndefined();
    expect(params.cancel_url).toBeUndefined();

    expect(result).toEqual({ sessionId: 'cs_1', url: null, clientSecret: 'cs_secret_1', mode: 'embedded' });
  });

  it('sem chave pública → fallback hospedado (success_url/cancel_url, sem ui_mode)', async () => {
    const { svc, create } = makeStripeService(null);
    create.mockResolvedValue({ id: 'cs_2', url: 'https://checkout.stripe.com/pay/cs_2', client_secret: null });

    const result = await svc.createCheckoutSession(BASE);

    const params = create.mock.calls[0][0];
    expect(params.ui_mode).toBeUndefined();
    expect(params.success_url).toBe(BASE.successUrl);
    expect(params.cancel_url).toBe(BASE.cancelUrl);

    expect(result).toEqual({
      sessionId: 'cs_2',
      url: 'https://checkout.stripe.com/pay/cs_2',
      clientSecret: null,
      mode: 'hosted',
    });
  });

  it('usa price_data com centavos e recorrência correta (anual cobra o total do ano)', async () => {
    const { svc, create } = makeStripeService('pk_test_public_abc');
    create.mockResolvedValue({ id: 'cs_3', url: null, client_secret: 'cs_secret_3' });

    await svc.createCheckoutSession({ ...BASE, billingCycle: 'YEARLY' });

    const params = create.mock.calls[0][0];
    expect(params.line_items[0].price_data.unit_amount).toBe(129000); // R$ 1.290 em centavos
    expect(params.line_items[0].price_data.recurring.interval).toBe('year');
    expect(params.mode).toBe('subscription');
  });

  it('usa stripePriceId diretamente quando o plano tem preço cadastrado no Stripe', async () => {
    const { svc, create } = makeStripeService('pk_test_public_abc');
    create.mockResolvedValue({ id: 'cs_4', url: null, client_secret: 'cs_secret_4' });

    await svc.createCheckoutSession({ ...BASE, stripePriceId: 'price_123' });

    const params = create.mock.calls[0][0];
    expect(params.line_items).toEqual([{ price: 'price_123', quantity: 1 }]);
    expect(params.ui_mode).toBe('embedded');
  });

  it('cupom do Stripe vai em discounts; metadata carrega companyId/planSlug/ciclo', async () => {
    const { svc, create } = makeStripeService('pk_test_public_abc');
    create.mockResolvedValue({ id: 'cs_5', url: null, client_secret: 'cs_secret_5' });

    await svc.createCheckoutSession({ ...BASE, couponCode: 'BEMVINDO10', localCouponCode: 'BEMVINDO10' });

    const params = create.mock.calls[0][0];
    expect(params.discounts).toEqual([{ coupon: 'BEMVINDO10' }]);
    expect(params.metadata).toEqual({
      companyId: 'company-1',
      planSlug: 'pro',
      billingCycle: 'MONTHLY',
      couponCode: 'BEMVINDO10',
    });
  });
});

// ===================================================================
// resolveCustomer — IDs salvos de assinaturas antigas podem apontar para
// customers apagados no Dashboard ou de outra chave (test/live). O Stripe
// devolve "No such customer" e quebra o checkout — aqui o customer é
// verificado e recriado para o erro não se repetir.
// ===================================================================

describe('StripeService: resolveCustomer', () => {
  function makeSvc() {
    const config = { get: jest.fn(() => 'sk_test_fake_123') };
    const svc = new StripeService(config as any);
    const retrieve = jest.fn();
    const create = jest.fn();
    (svc as any).stripe = { customers: { retrieve, create } };
    return { svc, retrieve, create };
  }

  const params = { companyId: 'company-1', email: 'cliente@empresa.com', name: 'Empresa 1' };
  const missing = (id: string) => {
    const err: any = new Error(`No such customer: '${id}'`);
    err.code = 'resource_missing';
    return err;
  };

  it('mantém o ID quando o customer existe no Stripe', async () => {
    const { svc, retrieve, create } = makeSvc();
    retrieve.mockResolvedValue({ id: 'cus_existente' });

    const id = await svc.resolveCustomer('cus_existente', params);

    expect(id).toBe('cus_existente');
    expect(create).not.toHaveBeenCalled();
  });

  it('recria o customer quando o Stripe responde "No such customer"', async () => {
    const { svc, retrieve, create } = makeSvc();
    retrieve.mockImplementation(async (id: string) => {
      if (id === 'cus_apagado') throw missing('cus_apagado');
      return { id };
    });
    create.mockResolvedValue({ id: 'cus_novo' });

    const id = await svc.resolveCustomer('cus_apagado', params);

    expect(id).toBe('cus_novo');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][1].idempotencyKey).toBe('customer-company-1');
  });

  it('customer APAGADO (retrieve devolve deleted: true, sem erro) também é recriado', async () => {
    const { svc, retrieve, create } = makeSvc();
    // O Stripe NÃO lança erro para customer apagado — devolve deleted: true
    retrieve.mockImplementation(async (id: string) => {
      if (id === 'cus_apagado') return { id, deleted: true };
      return { id };
    });
    create.mockResolvedValue({ id: 'cus_novo' });

    const id = await svc.resolveCustomer('cus_apagado', params);

    expect(id).toBe('cus_novo');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('replay de idempotência devolvendo customer apagado → cria com chave nova', async () => {
    const { svc, retrieve, create } = makeSvc();
    // Primeira criação (replay) devolve um customer que o Stripe não conhece
    create.mockResolvedValueOnce({ id: 'cus_fantasma' });
    create.mockResolvedValueOnce({ id: 'cus_real' });
    retrieve.mockImplementation(async (id: string) => {
      if (id === 'cus_fantasma') throw missing('cus_fantasma');
      return { id };
    });

    const id = await svc.resolveCustomer(null, params);

    expect(id).toBe('cus_real');
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][1].idempotencyKey).not.toBe('customer-company-1');
  });

  it('propaga outros erros (rede/chave) sem recriar o customer', async () => {
    const { svc, retrieve, create } = makeSvc();
    retrieve.mockImplementation(async () => {
      throw new Error('Connection error');
    });

    await expect(svc.resolveCustomer('cus_x', params)).rejects.toThrow('Connection error');
    expect(create).not.toHaveBeenCalled();
  });

  it('cria customer novo quando não há ID salvo', async () => {
    const { svc, retrieve, create } = makeSvc();
    retrieve.mockResolvedValue({ id: 'cus_novo' });
    create.mockResolvedValue({ id: 'cus_novo' });

    const id = await svc.resolveCustomer(null, params);

    expect(id).toBe('cus_novo');
    expect(create).toHaveBeenCalledTimes(1);
    expect(retrieve).toHaveBeenCalledWith('cus_novo');
  });
});

// ===================================================================
// customerExists / reusableTrialSetupIntent — o fluxo de trial reusa o
// SetupIntent pendente da mesma compra; intent ou customer de outra chave
// (test/live) ou apagado não pode ser reaproveitado.
// ===================================================================

describe('StripeService: customerExists / reusableTrialSetupIntent', () => {
  function makeSvc() {
    const config = { get: jest.fn(() => 'sk_test_fake_123') };
    const svc = new StripeService(config as any);
    const retrieve = jest.fn();
    const siRetrieve = jest.fn();
    (svc as any).stripe = {
      customers: { retrieve },
      setupIntents: { retrieve: siRetrieve },
    };
    return { svc, retrieve, siRetrieve };
  }

  const missing = (msg: string, code = 'resource_missing') => {
    const err: any = new Error(msg);
    err.code = code;
    return err;
  };

  it('customerExists: true quando existe, false em "No such customer"', async () => {
    const { svc, retrieve } = makeSvc();
    retrieve.mockResolvedValueOnce({ id: 'cus_1' });
    retrieve.mockRejectedValueOnce(missing("No such customer: 'cus_2'"));

    expect(await svc.customerExists('cus_1')).toBe(true);
    expect(await svc.customerExists('cus_2')).toBe(false);
  });

  it('customerExists: deleted: true (customer apagado) conta como morto', async () => {
    const { svc, retrieve } = makeSvc();
    retrieve.mockResolvedValue({ id: 'cus_1', deleted: true });

    expect(await svc.customerExists('cus_1')).toBe(false);
  });

  it('reusableTrialSetupIntent: intent pendente + customer vivo → reutiliza', async () => {
    const { svc, retrieve, siRetrieve } = makeSvc();
    siRetrieve.mockResolvedValue({ id: 'seti_1', status: 'requires_payment_method', customer: 'cus_1', client_secret: 's' });
    retrieve.mockResolvedValue({ id: 'cus_1' });

    const si = await svc.reusableTrialSetupIntent('seti_1', 'cus_1');

    expect(si?.id).toBe('seti_1');
  });

  it('reusableTrialSetupIntent: customer morto → null (cria intent novo)', async () => {
    const { svc, retrieve, siRetrieve } = makeSvc();
    siRetrieve.mockResolvedValue({ id: 'seti_1', status: 'requires_payment_method', customer: 'cus_1' });
    retrieve.mockRejectedValue(missing("No such customer: 'cus_1'"));

    expect(await svc.reusableTrialSetupIntent('seti_1', 'cus_1')).toBeNull();
  });

  it('reusableTrialSetupIntent: intent de outra chave/apagado → null', async () => {
    const { svc, siRetrieve } = makeSvc();
    siRetrieve.mockRejectedValue(missing("No such setupintent: 'seti_1'"));

    expect(await svc.reusableTrialSetupIntent('seti_1', null)).toBeNull();
  });

  it('reusableTrialSetupIntent: intent já resolvido (succeeded) → null', async () => {
    const { svc, siRetrieve } = makeSvc();
    siRetrieve.mockResolvedValue({ id: 'seti_1', status: 'succeeded', customer: 'cus_1' });

    expect(await svc.reusableTrialSetupIntent('seti_1', 'cus_1')).toBeNull();
  });
});
