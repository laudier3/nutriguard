'use client';

import Link from 'next/link';
import { useNavigationLoading } from '@/stores/navigation-store';
import { type ComponentProps, forwardRef } from 'react';

type NavLinkProps = ComponentProps<typeof Link>;

/**
 * Wrapper do next/link que dispara a barra de loading no clique.
 * Só mostra loading se o destino for diferente da página atual.
 */
export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(
  function NavLink({ onClick, href, ...props }, ref) {
    const { startLoading } = useNavigationLoading();

    const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
      // Não mostra loading se for link externo, âncora, ou mesma página
      const hrefStr = typeof href === 'string' ? href : href?.pathname || '';

      if (
        hrefStr &&
        !hrefStr.startsWith('http') &&
        !hrefStr.startsWith('#') &&
        !hrefStr.startsWith('mailto:') &&
        !hrefStr.startsWith('tel:')
      ) {
        startLoading();
      }

      onClick?.(e);
    };

    return <Link ref={ref} href={href} onClick={handleClick} {...props} />;
  },
);
