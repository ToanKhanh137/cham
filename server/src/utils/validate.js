import mongoose from 'mongoose';
import { badRequest, notFound } from './HttpError.js';

export function text(value, label, { min = 1, max }) {
  if (typeof value !== 'string') throw badRequest(`${label} không hợp lệ`);
  // bỏ ký tự điều khiển rồi mới đo độ dài
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (clean.length < min || clean.length > max) {
    throw badRequest(`${label} phải dài từ ${min} đến ${max} ký tự`);
  }
  return clean;
}

export function int(value, label, [min, max]) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw badRequest(`${label} phải là số nguyên từ ${min} đến ${max}`);
  }
  return n;
}

export function objectId(value) {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value)) throw notFound();
  return value;
}

export const ROOM_CODE = /^[A-Z0-9]{6}$/;

export function roomCode(value) {
  const code = String(value || '').toUpperCase();
  if (!ROOM_CODE.test(code)) throw notFound('Không tìm thấy phòng');
  return code;
}
