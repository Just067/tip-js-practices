export const taskColumns = `
  id,
  title,
  completed,
  priority,
  category_id AS "categoryId"`;

export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function buildListTasksQuery(filters = {}) {
  const conditions = [];
  const values = [];

  if (filters.completed != null) {
    values.push(filters.completed);
    conditions.push(`completed = $${values.length}`);
  }
  if (filters.priority != null) {
    values.push(filters.priority);
    conditions.push(`priority = $${values.length}`);
  }
  if (filters.categoryId != null) {
    values.push(filters.categoryId);
    conditions.push(`category_id = $${values.length}`);
  }
  if (filters.q) {
    values.push(`%${escapeLikePattern(filters.q)}%`);
    conditions.push(`title ILIKE $${values.length} ESCAPE '\\'`);
  }

  const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
  return {
    text: `SELECT ${taskColumns} FROM public.tasks${where} ORDER BY id`,
    values,
  };
}

export function buildUpdateTaskQuery(id, changes) {
  const assignments = [];
  const values = [];

  if (Object.hasOwn(changes, 'title')) {
    values.push(changes.title);
    assignments.push(`title = $${values.length}`);
  }
  if (Object.hasOwn(changes, 'completed')) {
    values.push(changes.completed);
    assignments.push(`completed = $${values.length}`);
  }
  if (Object.hasOwn(changes, 'priority')) {
    values.push(changes.priority);
    assignments.push(`priority = $${values.length}`);
  }
  if (Object.hasOwn(changes, 'categoryId')) {
    values.push(changes.categoryId);
    assignments.push(`category_id = $${values.length}`);
  }

  if (assignments.length === 0) {
    throw new Error('buildUpdateTaskQuery: нет полей для обновления.');
  }

  values.push(id);
  const idParam = `$${values.length}`;
  return {
    text: `UPDATE public.tasks SET ${assignments.join(', ')} WHERE id = ${idParam} RETURNING ${taskColumns}`,
    values,
  };
}