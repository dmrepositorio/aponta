import { useState } from 'react';
import { useUserScreenConfig } from '../../hooks/useUserScreenConfig';

/** Personalização da tela de clientes por usuário e o estado do modal que a edita. */
export function useOrganizationsScreenConfig() {
  // Sankhya Parity (br.com.sankhya.core.cad.parceiros): toolbar, drawer, personalização por usuário
  const {
    config: screenConfig,
    setColumnVisibility,
    setColumnOrder,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
  } = useUserScreenConfig('organizations', {
    grid: {
      columnVisibility: {
        legalName: true,
        document: true,
        stateRegistration: false,
        municipalRegistration: false,
        workFolder: false,
        serviceType: false,
        healthStatus: false,
      },
      density: 'compact',
    },
    form: {
      layout: 'CASCADE',
    },
    viewMode: 'GRID',
  });

  const [isScreenConfigModalOpen, setIsScreenConfigModalOpen] = useState(false);
  const [screenConfigInitialTab, setScreenConfigInitialTab] = useState<
    'grid' | 'form'
  >('grid');

  return {
    screenConfig,
    setColumnVisibility,
    setColumnOrder,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
    isScreenConfigModalOpen,
    setIsScreenConfigModalOpen,
    screenConfigInitialTab,
    setScreenConfigInitialTab,
  };
}
