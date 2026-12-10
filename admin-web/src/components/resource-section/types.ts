// Shapes a page passes to ResourceSection to describe its form fields and list columns.
import type { ReactNode } from 'react';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'date' | 'datetime-local' | 'time' | 'url' | 'number' | 'select';
  options?: { value: string; label: string }[];
  optional?: boolean;
  hint?: string;
  /** Shortest accepted text, checked by the browser before anything is sent. */
  minLength?: number;
}

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
}
