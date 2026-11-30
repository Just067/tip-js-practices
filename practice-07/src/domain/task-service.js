// Чистые функции: без React, DOM, сети, случайных значений и изменения аргументов.
const PRIORITIES = ['low', 'medium', 'high'];

export function validateTaskDraft(draft, categories) {
  const errors = {};

  // title
  let title = draft?.title;
  if (typeof title !== 'string') {
    errors.title = 'Название обязательно и должно быть строкой';
    title = '';
  } else {
    title = title.trim();
    if (title.length < 1) errors.title = 'Название не может быть пустым';
    else if (title.length > 100) errors.title = 'Название не должно превышать 100 символов';
  }

  // priority
  const priority = draft?.priority;
  if (!PRIORITIES.includes(priority)) {
    errors.priority = 'Недопустимый приоритет';
  }

  // categoryId — принимаем только целое число или строку из одних цифр
  let categoryId;
  const raw = draft?.categoryId;
  if (typeof raw === 'number') {
    if (!Number.isInteger(raw)) {
      errors.categoryId = 'Категория должна быть целым числом';
    } else {
      categoryId = raw;
    }
  } else if (typeof raw === 'string') {
    const s = raw.trim();
    if (s === '') {
      errors.categoryId = 'Категория обязательна';
    } else if (!/^\d+$/.test(s)) {
      errors.categoryId = 'Категория должна быть числом без лишних символов';
    } else {
      categoryId = Number(s);
    }
  } else {
    errors.categoryId = 'Категория обязательна';
  }

  if (categoryId !== undefined && !categories.some(c => c.id === categoryId)) {
    errors.categoryId = 'Категория не найдена';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    value: valid ? { title, priority, categoryId } : undefined,
    errors,
  };
}

export function selectTasks(tasks, filters) {
  const q = (filters?.q ?? '').trim().toLowerCase();
  const completed = filters?.completed ?? '';
  const priority = filters?.priority ?? '';
  const categoryId = filters?.categoryId ?? '';

  return tasks.filter(task => {
    if (q && !task.title.toLowerCase().includes(q)) return false;
    if (completed === 'true' && !task.completed) return false;
    if (completed === 'false' && task.completed) return false;
    if (priority && task.priority !== priority) return false;
    if (categoryId && String(task.categoryId) !== String(categoryId)) return false;
    return true;
  });
}

export function getTaskStats(tasks) {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  return { total, completed, active: total - completed };
}

export function addTask(tasks, value, id) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Некорректный id');
  }
  if (tasks.some(t => t.id === id)) {
    throw new Error('id уже существует');
  }
  return [
    ...tasks,
    {
      id,
      title: value.title,
      priority: value.priority,
      categoryId: value.categoryId,
      completed: false,
    },
  ];
}

export function updateTask(tasks, id, value) {
  const index = tasks.findIndex(t => t.id === id);
  if (index === -1) return tasks;
  const next = tasks.slice();
  next[index] = {
    ...tasks[index],
    title: value.title,
    priority: value.priority,
    categoryId: value.categoryId,
  };
  return next;
}

export function toggleTask(tasks, id) {
  const index = tasks.findIndex(t => t.id === id);
  if (index === -1) return tasks;
  const next = tasks.slice();
  next[index] = { ...tasks[index], completed: !tasks[index].completed };
  return next;
}

export function removeTask(tasks, id) {
  return tasks.filter(t => t.id !== id);
}