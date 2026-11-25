'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

import type { BranchLocationPickerMapProps } from './branch-location-picker-map';

export const BranchLocationPickerMap: ComponentType<BranchLocationPickerMapProps> = dynamic(
  async () => {
    const mod = await import('./branch-location-picker-map');
    return mod.BranchLocationPickerMap;
  },
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#0d1117] text-sm text-[#e6edf3]">
        Harita yükleniyor…
      </div>
    ),
  },
);