// Readers and writers for the JSON columns of questions and answers (choices, keys, responses).
import type { Prisma } from '@prisma/client';

export interface Option {
  id: string;
  text: string;
}

export interface ResponseValue {
  selected?: string[];
  text?: string;
}

export const asOptions = (value: Prisma.JsonValue): Option[] => (Array.isArray(value) ? (value as unknown as Option[]) : []);
export const asIds = (value: Prisma.JsonValue): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
export const asResponse = (value: Prisma.JsonValue): ResponseValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as ResponseValue) : {};
export const json = (value: unknown) => value as Prisma.InputJsonValue;
