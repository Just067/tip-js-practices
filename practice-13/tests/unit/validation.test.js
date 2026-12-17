import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../src/errors.js';
import { validateTaskInput } from '../../src/task-validation.js';
import { parseFilters, parsePositiveId } from '../../src/validation.js';

const categories = new Set([1, 2, 3]);

test('parsePositiveId принимает диапазон integer PostgreSQL', () => {
  assert.equal(parsePositiveId('1'), 1);
  assert.equal(parsePositiveId('2147483647'), 2147483647);
});

test('parsePositiveId отклоняет неоднозначные и недопустимые значения', () => {
  for (const value of ['0', '-1', '+1', '01', '1.0', ' 1', '2147483648', 'abc']) {
    assert.equal(parsePositiveId(value), null, value);
  }
});

test('parseFilters разбирает полный набор фильтров', () => {
  const params = new URLSearchParams({
    completed: 'false',
    priority: 'high',
    categoryId: '2',
    q: '  ПРОВЕР  ',
  });
  assert.deepEqual(parseFilters(params), {
    completed: false,
    priority: 'high',
    categoryId: 2,
    q: 'ПРОВЕР',
  });
});

test('parseFilters возвращает нейтральные значения без query', () => {
  assert.deepEqual(parseFilters(new URLSearchParams()), {
    completed: null,
    priority: null,
    categoryId: null,
    q: '',
  });
});

test('parseFilters отклоняет неизвестный и повторённый параметр', () => {
  assert.throws(
    () => parseFilters(new URLSearchParams('page=1')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
  assert.throws(
    () => parseFilters(new URLSearchParams('q=a&q=b')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
});

test('validateTaskInput нормализует POST без изменения исходного объекта', () => {
  const source = { title: '  Новая задача  ', priority: 'medium', categoryId: 2 };
  const result = validateTaskInput(source, { categoryIds: categories });
  assert.deepEqual(result, { title: 'Новая задача', priority: 'medium', categoryId: 2 });
  assert.equal(source.title, '  Новая задача  ');
  assert.notEqual(result, source);
});

test('validateTaskInput сохраняет false при частичном обновлении', () => {
  assert.deepEqual(
    validateTaskInput({ completed: false }, { partial: true, categoryIds: categories }),
    { completed: false },
  );
});

test('validateTaskInput отклоняет не-объект, массив и null', () => {
  for (const bad of [null, [1], 'str', 42, true, undefined]) {
    assert.throws(
      () => validateTaskInput(bad, { categoryIds: categories }),
      (error) => error instanceof ApiError && error.code === 'VALIDATION_ERROR',
      String(bad),
    );
  }
});

test('validateTaskInput сообщает обязательные и неизвестные поля POST', () => {
  assert.throws(
    () => validateTaskInput({ title: 'X' }, { categoryIds: categories }),
    (error) =>
      error instanceof ApiError &&
      error.code === 'VALIDATION_ERROR' &&
      Boolean(error.details.priority) &&
      Boolean(error.details.categoryId),
  );
  assert.throws(
    () =>
      validateTaskInput(
        { title: 'X', priority: 'low', categoryId: 1, extra: 'no' },
        { categoryIds: categories },
      ),
    (error) =>
      error instanceof ApiError &&
      error.code === 'VALIDATION_ERROR' &&
      Boolean(error.details.extra),
  );
  // completed запрещён в POST
  assert.throws(
    () =>
      validateTaskInput(
        { title: 'X', priority: 'low', categoryId: 1, completed: true },
        { categoryIds: categories },
      ),
    (error) => error instanceof ApiError && Boolean(error.details.completed),
  );
});

test('validateTaskInput отклоняет пустой PATCH и несуществующую категорию', () => {
  assert.throws(
    () => validateTaskInput({}, { partial: true, categoryIds: categories }),
    (error) =>
      error instanceof ApiError && error.code === 'VALIDATION_ERROR' && Boolean(error.details.body),
  );
  assert.throws(
    () => validateTaskInput({ categoryId: 999 }, { partial: true, categoryIds: categories }),
    (error) =>
      error instanceof ApiError &&
      error.code === 'VALIDATION_ERROR' &&
      Boolean(error.details.categoryId),
  );
});

test('validateTaskInput проверяет границы title, priority и тип completed', () => {
  // title
  assert.throws(
    () =>
      validateTaskInput({ title: '', priority: 'low', categoryId: 1 }, { categoryIds: categories }),
    (e) => e instanceof ApiError && Boolean(e.details.title),
  );
  assert.throws(
    () =>
      validateTaskInput(
        { title: 'a'.repeat(101), priority: 'low', categoryId: 1 },
        { categoryIds: categories },
      ),
    (e) => e instanceof ApiError && Boolean(e.details.title),
  );
  assert.throws(
    () =>
      validateTaskInput({ title: 42, priority: 'low', categoryId: 1 }, { categoryIds: categories }),
    (e) => e instanceof ApiError && Boolean(e.details.title),
  );

  // priority
  for (const bad of ['LOW', 'urgent', 1, null]) {
    assert.throws(
      () =>
        validateTaskInput(
          { title: 'X', priority: bad, categoryId: 1 },
          { categoryIds: categories },
        ),
      (e) => e instanceof ApiError && Boolean(e.details.priority),
      `priority=${bad}`,
    );
  }

  // completed
  for (const bad of ['true', 1, 0, null]) {
    assert.throws(
      () => validateTaskInput({ completed: bad }, { partial: true, categoryIds: categories }),
      (e) => e instanceof ApiError && Boolean(e.details.completed),
      `completed=${bad}`,
    );
  }

  // categoryId
  for (const bad of [0, 2147483648, 1.5, '1']) {
    assert.throws(
      () => validateTaskInput({ categoryId: bad }, { partial: true, categoryIds: categories }),
      (e) => e instanceof ApiError && Boolean(e.details.categoryId),
      `categoryId=${bad}`,
    );
  }
});
