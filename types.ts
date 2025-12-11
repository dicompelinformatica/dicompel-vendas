import { Dispatch, SetStateAction } from 'react';

export enum Unit {
  UNI = 'UNI',
  KG = 'KG',
  MT = 'MT',
  LT = 'LT',
}

export interface InventoryItem {
  id: string;
  productCode: string;
  description: string;
  lot: string;
  location: string;
  subLocation: string;
  origin: string;
  quantity: number;
  unit: Unit;
  counterName: string;
  countTimestamp: number;
}

export type Stage = 'SETUP' | 'FIRST_COUNT' | 'SETUP_COUNTER_2' | 'SECOND_COUNT' | 'COMPARISON' | 'SETUP_COUNTER_3' | 'THIRD_COUNT' | 'FINAL_REPORT';