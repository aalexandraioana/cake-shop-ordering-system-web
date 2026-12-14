import type { ReactNode } from 'react'
export interface BasketItem { key: string; product_id: number; weight_g?: number; boxes?: number; message?: string; figurines?: boolean; notes?: string; photo?: boolean }
export function BasketProvider({ children }: { children: ReactNode }) { return <>{children}</> }
export function useBasket() { return { items: [] as BasketItem[], count: 0, add: async (_i: Omit<BasketItem, 'key'>, _p?: File) => {} } }
