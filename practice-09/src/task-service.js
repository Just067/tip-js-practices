// Все фильтры объединяются через И. Исходный массив не изменяется.
export function selectTasks(tasks, filters) {
  return tasks.filter(task => {
    if (filters.completed !== null && task.completed !== filters.completed) return false;
    if (filters.priority !== null && task.priority !== filters.priority) return false;
    if (filters.categoryId !== null && task.categoryId !== filters.categoryId) return false;
    
    if (filters.q !== '') {
      const title = task.title.toLocaleLowerCase('ru-RU');
      const query = filters.q.toLocaleLowerCase('ru-RU');
      if (!title.includes(query)) return false;
    }
    
    return true;
  });
}

// Поиск по полю id, не по индексу. Возвращает задачу или null.
export function findTask(tasks, id) {
  return tasks.find(task => task.id === id) ?? null;
}