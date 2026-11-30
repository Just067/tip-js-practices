import { useState } from 'react';
import { tasks as initialTasks, categories } from './data.js';
import { createInitialFilters } from './variant.js';
import {
  addTask, updateTask, toggleTask, removeTask,
  selectTasks, getTaskStats,
} from './domain/task-service.js';
import TaskForm from './components/TaskForm.jsx';
import TaskFilters from './components/TaskFilters.jsx';
import TaskList from './components/TaskList.jsx';
import TaskStats from './components/TaskStats.jsx';

export default function App() {
  const [tasks, setTasks] = useState(() => initialTasks.map(t => ({ ...t })));
  const [filters, setFilters] = useState(createInitialFilters);
  const [editingId, setEditingId] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');

  const visibleTasks = selectTasks(tasks, filters);
  const stats = getTaskStats(tasks);
  const editingTask = editingId == null ? null : tasks.find(t => t.id === editingId) ?? null;

  const handleSave = value => {
    if (editingId == null) {
      setTasks(prev => {
        const nextId = prev.length === 0 ? 1 : Math.max(...prev.map(t => t.id)) + 1;
        return addTask(prev, value, nextId);
      });
      setStatusMessage(`Создана задача «${value.title}»`);
      return true;
    }
    if (!editingTask) return false;

    setTasks(prev => updateTask(prev, editingId, value));
    setEditingId(null);
    setStatusMessage(`Задача «${value.title}» обновлена`);
    return true;
  };

  const handleToggle = id => {
    setTasks(prev => toggleTask(prev, id));
    setStatusMessage('Статус задачи изменён');
  };

  const handleEdit = id => {
    setEditingId(id);
    setStatusMessage('');
  };

  const handleCancel = () => {
    setEditingId(null);
    setStatusMessage('');
  };

  const handleDelete = id => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return;

    setTasks(prev => removeTask(prev, id));
    if (editingId === id) setEditingId(null);
    setStatusMessage(`Задача «${task.title}» удалена`);
  };

  return (
    <main>
      <h1>Задачи на React</h1>
      <p>ПР7: данные в памяти. Обновление страницы восстанавливает исходный набор.</p>

      {statusMessage && <p role="status">{statusMessage}</p>}

      <TaskStats stats={stats} />
      <TaskFilters filters={filters} categories={categories} onChange={setFilters} />

      <TaskForm
        key={editingId ?? 'new'}
        categories={categories}
        initialTask={editingTask}
        onSave={handleSave}
        onCancel={handleCancel}
      />

      <TaskList
        tasks={visibleTasks}
        categories={categories}
        onToggle={handleToggle}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />
    </main>
  );
}