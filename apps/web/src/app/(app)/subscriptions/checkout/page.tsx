'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, CheckCircle2, CreditCard, QrCode, Barcode, Shield,
  Sparkles, Lock, Percent,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';

const paymentMethods = [
  { id: 'pix', name: 'PIX', icon: QrCode, description: 'Pagamento instantâneo via QR Code' },
  { id: 'credit_card', name: 'Cartão de Crédito', icon: CreditCard, description: 'Até 12x sem juros' },
  { id: 'boleto', name: 'Boleto', icon: Barcode, description: 'Vencimento em 3 dias úteis' },
];

export default function CheckoutPage() {
  const [step, setStep] = useState<'plan' | 'payment' | 'processing' | 'done'>('payment');
  const [selectedMethod, setSelectedMethod] = useState('pix');
  const [couponCode, setCouponCode] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const plan = { name: 'Profissional', price: 247, billingCycle: 'MONTHLY' };
  const discount = couponApplied ? 24.70 : 0;
  const total = plan.price - discount;

  const handleApplyCoupon = () => {
    if (!couponCode) { toast.error('Digite um código de cupom'); return; }
    setCouponApplied(true);
    toast.success('Cupom aplicado! 10% de desconto');
  };

  const handlePay = async () => {
    setIsLoading(true);
    setStep('processing');
    // Simulate payment processing
    await new Promise((r) => setTimeout(r, 2000));

    if (selectedMethod === 'pix') {
      toast.success('QR Code PIX gerado!');
      setStep('done');
    } else {
      toast.success('Pagamento aprovado!');
      router.push('/dashboard');
    }
    setIsLoading(false);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Checkout</h1>
          <p className="text-muted-foreground">Finalize sua assinatura</p>
        </div>
      </div>

      {/* Order Summary */}
      <Card>
        <CardHeader><CardTitle>Resumo do Pedido</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Plano {plan.name}</span>
            <span className="text-foreground font-medium">{formatCurrency(plan.price)}/mês</span>
          </div>
          {couponApplied && (
            <div className="flex justify-between text-sm">
              <span className="text-success flex items-center gap-1"><Percent className="h-3.5 w-3.5" /> Cupom aplicado</span>
              <span className="text-success">-{formatCurrency(discount)}</span>
            </div>
          )}
          <div className="flex justify-between pt-3 border-t text-base">
            <span className="font-semibold text-foreground">Total</span>
            <span className="font-bold text-foreground">{formatCurrency(total)}/mês</span>
          </div>
        </CardContent>
      </Card>

      {/* Coupon */}
      {!couponApplied && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <Input placeholder="Código do cupom" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} className="flex-1" />
              <Button variant="outline" onClick={handleApplyCoupon}>Aplicar</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payment Methods */}
      <Card>
        <CardHeader>
          <CardTitle>Método de Pagamento</CardTitle>
          <CardDescription>Escolha como deseja pagar</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {paymentMethods.map((method) => (
            <button
              key={method.id}
              onClick={() => setSelectedMethod(method.id)}
              className={cn(
                'w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left',
                selectedMethod === method.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30',
              )}
            >
              <method.icon className={cn('h-8 w-8', selectedMethod === method.id ? 'text-primary' : 'text-muted-foreground')} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">{method.name}</p>
                <p className="text-xs text-muted-foreground">{method.description}</p>
              </div>
              <div className={cn('w-5 h-5 rounded-full border-2 flex items-center justify-center', selectedMethod === method.id ? 'border-primary bg-primary' : 'border-border')}>
                {selectedMethod === method.id && <div className="w-2 h-2 rounded-full bg-white" />}
              </div>
            </button>
          ))}
        </CardContent>
      </Card>

      {/* PIX QR Code (when PIX is selected and paid) */}
      {selectedMethod === 'pix' && step === 'done' && (
        <Card className="text-center">
          <CardContent className="p-8">
            <QrCode className="w-40 h-40 mx-auto text-primary mb-4" />
            <p className="text-sm font-semibold text-foreground mb-2">Escaneie o QR Code</p>
            <p className="text-xs text-muted-foreground mb-4">Use o app do seu banco para pagar</p>
            <Button variant="outline" size="sm">Copiar código PIX</Button>
            <p className="text-xs text-muted-foreground mt-4">O pagamento é confirmado em até 30 segundos</p>
          </CardContent>
        </Card>
      )}

      {/* Pay button */}
      {step === 'payment' && (
        <div className="space-y-3">
          <Button variant="gradient" size="lg" className="w-full" loading={isLoading} onClick={handlePay}>
            <Lock className="h-4 w-4 mr-2" /> Pagar {formatCurrency(total)}
          </Button>
          <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
            <Shield className="h-3 w-3" /> Pagamento seguro via Mercado Pago
          </p>
        </div>
      )}
    </motion.div>
  );
}
