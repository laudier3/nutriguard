import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...options,
  }).format(new Date(date));
}

export function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 11) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
  }
  if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
  }
  return phone;
}

export function formatCnpj(cnpj: string): string {
  const cleaned = cnpj.replace(/\D/g, '');
  return cleaned.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    '$1.$2.$3/$4-$5',
  );
}

/** Formata enquanto digita: aplica a máscara 00.000.000/0000-00 progressivamente */
export function formatCnpjInput(value: string): string {
  const raw = value.replace(/\D/g, '').slice(0, 14);
  let masked = '';
  if (raw.length > 0) masked = raw.slice(0, 2);
  if (raw.length > 2) masked += '.' + raw.slice(2, 5);
  if (raw.length > 5) masked += '.' + raw.slice(5, 8);
  if (raw.length > 8) masked += '/' + raw.slice(8, 12);
  if (raw.length > 12) masked += '-' + raw.slice(12, 14);
  return masked;
}

/** Valida dígitos verificadores do CNPJ */
export function validateCnpj(cnpj: string): boolean {
  const cleaned = cnpj.replace(/\D/g, '');
  if (cleaned.length !== 14) return false;
  // Reject known invalid patterns (all same digit)
  if (/^(\d)\1{13}$/.test(cleaned)) return false;

  const calc = (digits: string, weights: number[]): number => {
    const sum = digits.split('').reduce((acc, d, i) => acc + parseInt(d, 10) * weights[i], 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  const body = cleaned.slice(0, 12);
  const d1 = calc(body, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(body + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);

  return d1 === parseInt(cleaned[12], 10) && d2 === parseInt(cleaned[13], 10);
}

export function formatCpf(cpf: string): string {
  const cleaned = cpf.replace(/\D/g, '');
  return cleaned.replace(
    /^(\d{3})(\d{3})(\d{3})(\d{2})$/,
    '$1.$2.$3-$4',
  );
}

/** Formata enquanto digita: aplica a máscara 000.000.000-00 progressivamente */
export function formatCpfInput(value: string): string {
  const raw = value.replace(/\D/g, '').slice(0, 11);
  let masked = '';
  if (raw.length > 0) masked = raw.slice(0, 3);
  if (raw.length > 3) masked += '.' + raw.slice(3, 6);
  if (raw.length > 6) masked += '.' + raw.slice(6, 9);
  if (raw.length > 9) masked += '-' + raw.slice(9, 11);
  return masked;
}

/** Valida dígitos verificadores do CPF */
export function validateCpf(cpf: string): boolean {
  const cleaned = cpf.replace(/\D/g, '');
  if (cleaned.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cleaned)) return false;

  const calc = (digits: string, factor: number): number => {
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      sum += parseInt(digits[i], 10) * (factor - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  const d1 = calc(cleaned.slice(0, 9), 10);
  const d2 = calc(cleaned.slice(0, 10), 11);

  return d1 === parseInt(cleaned[9], 10) && d2 === parseInt(cleaned[10], 10);
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Converte uma chave de arquivo (ex: "avatars/uuid.jpg") em uma URL de
 * visualização através do proxy da API, que gera uma URL assinada do S3.
 *
 * Se o valor já for uma URL completa (legado), tenta extrair a chave dela.
 * Retorna null se a chave for vazia/inválida.
 */
export function getFileViewUrl(keyOrUrl: string | null | undefined): string | null {
  if (!keyOrUrl) return null;

  // Se for uma chave simples (não é URL completa), monta a URL de view
  if (!keyOrUrl.startsWith('http://') && !keyOrUrl.startsWith('https://')) {
    return `/api/v1/upload/view?key=${encodeURIComponent(keyOrUrl)}`;
  }

  // Caso legado: avatar salvo como URL completa do S3/MinIO
  // Formato: http://host:port/bucket/key
  try {
    const parsed = new URL(keyOrUrl);
    // O pathname tem formato /bucket/key — remove o primeiro segmento (bucket)
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length >= 2) {
      // Remove o nome do bucket e junta o resto como key
      const key = segments.slice(1).join('/');
      if (key) {
        return `/api/v1/upload/view?key=${encodeURIComponent(key)}`;
      }
    }
  } catch {
    // Se não conseguir parsear, ignora
  }

  // Fallback: retorna o valor original (provavelmente não vai funcionar)
  return keyOrUrl;
}
