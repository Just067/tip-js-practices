const EMPTY_FILTERS = { q: '', completed: '', priority: '', categoryId: '' };

export default function TaskFilters({ filters, categories, onChange }) {
  const update = field => e => onChange({ ...filters, [field]: e.target.value });

  return (
    <section aria-label="Фильтры">
      <h2>Фильтры</h2>

      <label htmlFor="filter-q">Поиск по названию</label>
      <input
        id="filter-q"
        type="search"
        value={filters.q}
        onChange={update('q')}
      />

      <label htmlFor="filter-completed">Статус</label>
      <select
        id="filter-completed"
        value={filters.completed}
        onChange={update('completed')}
      >
        <option value="">Все</option>
        <option value="true">Выполненные</option>
        <option value="false">В работе</option>
      </select>

      <label htmlFor="filter-priority">Приоритет</label>
      <select
        id="filter-priority"
        value={filters.priority}
        onChange={update('priority')}
      >
        <option value="">Все</option>
        <option value="low">Низкий</option>
        <option value="medium">Средний</option>
        <option value="high">Высокий</option>
      </select>

      <label htmlFor="filter-category">Категория</label>
      <select
        id="filter-category"
        value={filters.categoryId}
        onChange={update('categoryId')}
      >
        <option value="">Все</option>
        {categories.map(c => (
          <option key={c.id} value={String(c.id)}>{c.name}</option>
        ))}
      </select>

      <button type="button" onClick={() => onChange(EMPTY_FILTERS)}>
        Сбросить фильтры
      </button>
    </section>
  );
}