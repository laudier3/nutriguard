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
