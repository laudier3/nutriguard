'use client';

import { createContext, useContext } from 'react';

interface MobileSidebarContextType {
  open: boolean;
  setOpen: (v: boolean) => void;
  toggle: () => void;
}

export const MobileSidebarContext = createContext<MobileSidebarContextType>({
  open: false,
  setOpen: () => {},
  toggle: () => {},
});

export const useMobileSidebar = () => useContext(MobileSidebarContext);
