import { useState } from 'react';
import { validateTaskDraft } from '../domain/task-service.js';

const PRIORITY_LABELS = { low: 'Низкий', medium: 'Средний', high: 'Высокий' };

function makeDraft(initialTask, categories) {
  if (initialTask) {
    return {
      title: initialTask.title,
      priority: initialTask.priority,
      categoryId: String(initialTask.categoryId),
    };
  }
  return {
    title: '',
    priority: 'medium',
    categoryId: categories.length ? String(categories[0].id) : '',
  };
}

export default function TaskForm({ categories, initialTask = null, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => makeDraft(initialTask, categories));
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState('');

  const isEditing = initialTask !== null && initialTask !== undefined;
  const update = field => e => setDraft(prev => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = e => {
    e.preventDefault();
    setSaveError('');

    const result = validateTaskDraft(draft, categories);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});

    const ok = onSave(result.value);
    if (ok) {
      if (!isEditing) {
        setDraft(makeDraft(null, categories));
      }
      // при редактировании key в App сменится → форма пересоздастся
    } else {
      setSaveError('Не удалось сохранить: запись не найдена');
    }
  };

  return (
    <section aria-label="Форма задачи">
      <h2>{isEditing ? 'Редактирование задачи' : 'Новая задача'}</h2>
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor="task-title">Название</label>
        <input
          id="task-title"
          value={draft.title}
          onChange={update('title')}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'task-title-error' : undefined}
        />
        {errors.title && <p className="error" id="task-title-error">{errors.title}</p>}

        <label htmlFor="task-priority">Приоритет</label>
        <select
          id="task-priority"
          value={draft.priority}
          onChange={update('priority')}
          aria-invalid={Boolean(errors.priority)}
          aria-describedby={errors.priority ? 'task-priority-error' : undefined}
        >
          <option value="low">{PRIORITY_LABELS.low}</option>
          <option value="medium">{PRIORITY_LABELS.medium}</option>
          <option value="high">{PRIORITY_LABELS.high}</option>
        </select>
        {errors.priority && <p className="error" id="task-priority-error">{errors.priority}</p>}

        <label htmlFor="task-category">Категория</label>
        <select
          id="task-category"
          value={draft.categoryId}
          onChange={update('categoryId')}
          aria-invalid={Boolean(errors.categoryId)}
          aria-describedby={errors.categoryId ? 'task-category-error' : undefined}
        >
          {categories.length === 0 && <option value="">— нет категорий —</option>}
          {categories.map(c => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>
        {errors.categoryId && <p className="error" id="task-category-error">{errors.categoryId}</p>}

        <div className="actions">
          <button type="submit">{isEditing ? 'Сохранить' : 'Создать'}</button>
          {isEditing && (
            <button type="button" onClick={onCancel}>Отмена</button>
          )}
        </div>

        {saveError && <p role="alert">{saveError}</p>}
      </form>
    </section>
  );
}