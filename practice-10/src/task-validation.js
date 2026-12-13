import { ApiError } from './errors.js';

const PRIORITIES = new Set(['low', 'medium', 'high']);
const ALLOWED = new Set(['title', 'priority', 'categoryId', 'completed']);

export function validateTaskInput(value, { partial = false, categoryIds } = {}) {
  const details = Object.create(null);

  // Тело — обычный JSON-объект, не массив, не null, не примитив
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Тело должно быть JSON-объектом.', {
      body: 'Тело должно быть JSON-объектом.',
    });
  }

  // Неизвестные поля
  for (const key of Object.keys(value)) {
    if (!ALLOWED.has(key)) details[key] = 'Неизвестное поле.';
  }

  // id запрещён всегда
  if (Object.hasOwn(value, 'id')) details.id = 'Поле id назначается сервером.';

  // completed в POST запрещён (в PATCH — разрешён)
  if (!partial && Object.hasOwn(value, 'completed')) {
    details.completed = 'Поле completed назначается сервером.';
  }

  const result = {};

  // title
  if (Object.hasOwn(value, 'title')) {
    if (typeof value.title !== 'string') {
      details.title = 'Название должно быть строкой.';
    } else {
      const trimmed = value.title.trim();
      if (trimmed.length < 1 || trimmed.length > 100) {
        details.title = 'Название должно содержать от 1 до 100 символов.';
      } else {
        result.title = trimmed;
      }
    }
  } else if (!partial) {
    details.title = 'Название обязательно.';
  }

  // priority
  if (Object.hasOwn(value, 'priority')) {
    if (typeof value.priority !== 'string' || !PRIORITIES.has(value.priority)) {
      details.priority = 'Приоритет должен быть low, medium или high.';
    } else {
      result.priority = value.priority;
    }
  } else if (!partial) {
    details.priority = 'Приоритет обязателен.';
  }

  // categoryId
  if (Object.hasOwn(value, 'categoryId')) {
    if (!Number.isSafeInteger(value.categoryId) || value.categoryId < 1) {
      details.categoryId = 'categoryId должен быть положительным целым числом.';
    } else if (categoryIds && !categoryIds.has(value.categoryId)) {
      details.categoryId = 'Неизвестная категория.';
    } else {
      result.categoryId = value.categoryId;
    }
  } else if (!partial) {
    details.categoryId = 'Категория обязательна.';
  }

  // completed (только PATCH)
  if (partial && Object.hasOwn(value, 'completed')) {
    if (typeof value.completed !== 'boolean') {
      details.completed = 'completed должен быть boolean.';
    } else {
      result.completed = value.completed;
    }
  }

  // Пустой PATCH (нет ни одного валидного поля и нет других ошибок)
  if (partial && Object.keys(result).length === 0 && Object.keys(details).length === 0) {
    details.body = 'Пустой PATCH запрещён.';
  }

  if (Object.keys(details).length > 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Данные не прошли проверку.', details);
  }

  return result;
}