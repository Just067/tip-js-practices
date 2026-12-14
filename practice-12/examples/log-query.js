// Демонстрация: buildListTasksQuery генерирует SQL по фильтру,
// затем этот же запрос выполняется через pg и печатается таблица.
import { readConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { buildListTasksQuery } from '../src/query-builders.js';

const config = readConfig();
const pool = createPool(config.connectionString);

try {
  const filters = { completed: false };
  const { text, values } = buildListTasksQuery(filters);

  console.log('=== Фильтр:', JSON.stringify(filters));
  console.log('\n=== Сгенерированный SQL:');
  console.log(text);
  console.log('\n=== Параметры (values):', values);

  const result = await pool.query({ text, values });

  console.log('\n=== Результат запроса (' + result.rows.length + ' строк):');
  console.table(result.rows);
} finally {
  await pool.end();
}