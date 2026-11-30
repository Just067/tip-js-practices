import { ApiError } from './errors.js';

// raw: строка; результат: безопасное положительное целое либо null.
export function parsePositiveId(raw) {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

// URLSearchParams -> { completed: boolean|null, priority: string|null,
// categoryId: number|null, q: string }. Ошибка: ApiError(400, 'INVALID_QUERY', ...).
export function parseFilters(searchParams) {
  const allowed = ['completed', 'priority', 'categoryId', 'q'];
  
  // 1. Проверка на неизвестные параметры
  for (const key of searchParams.keys()) {
    if (!allowed.includes(key)) {
      throw new ApiError(400, 'INVALID_QUERY', `Неизвестный параметр запроса: ${key}.`);
    }
  }
  
  // 2. Проверка на дубликаты
  for (const key of allowed) {
    if (searchParams.getAll(key).length > 1) {
      throw new ApiError(400, 'INVALID_QUERY', `Параметр ${key} не должен повторяться.`);
    }
  }

  const filters = { completed: null, priority: null, categoryId: null, q: '' };

  // 3. Валидация значений
  const rawCompleted = searchParams.get('completed');
  if (rawCompleted !== null) {
    if (rawCompleted !== 'true' && rawCompleted !== 'false') {
      throw new ApiError(400, 'INVALID_QUERY', 'Параметр completed должен быть true или false.');
    }
    filters.completed = rawCompleted === 'true'; // явное преобразование
  }

  const rawPriority = searchParams.get('priority');
  if (rawPriority !== null) {
    if (!['low', 'medium', 'high'].includes(rawPriority)) {
      throw new ApiError(400, 'INVALID_QUERY', 'Параметр priority должен быть low, medium или high.');
    }
    filters.priority = rawPriority;
  }

  const rawCategoryId = searchParams.get('categoryId');
  if (rawCategoryId !== null) {
    const parsed = parsePositiveId(rawCategoryId);
    if (parsed === null) {
      throw new ApiError(400, 'INVALID_QUERY', 'Параметр categoryId должен быть положительным целым числом.');
    }
    filters.categoryId = parsed;
  }

  const rawQ = searchParams.get('q');
  if (rawQ !== null) {
    const trimmed = rawQ.trim();
    if (trimmed.length > 100) {
      throw new ApiError(400, 'INVALID_QUERY', 'Параметр q не должен превышать 100 символов.');
    }
    filters.q = trimmed;
  }

  return filters;
}