-- Q1: все задачи с category_name, порядок t.id.
SELECT t.id, t.title, t.completed, t.priority, t.category_id, c.name AS category_name
FROM public.tasks t
JOIN public.categories c ON c.id = t.category_id
ORDER BY t.id;

-- Q2: незавершённые high в категории 2 (id 4, 34).
SELECT id, title, completed, priority, category_id
FROM public.tasks
WHERE completed = false AND priority = 'high' AND category_id = 2
ORDER BY id;

-- Q3: название содержит ПРОВЕР без учёта регистра (id 7, 16).
SELECT id, title, completed, priority, category_id
FROM public.tasks
WHERE title ILIKE '%ПРОВЕР%'
ORDER BY id;

-- Q4: число задач в каждой категории, включая пустые (LEFT JOIN).
SELECT c.id AS category_id, c.name AS category_name, count(t.id) AS task_count
FROM public.categories c
LEFT JOIN public.tasks t ON t.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;

-- Q5: число выполненных и невыполненных задач по категориям.
SELECT c.id AS category_id, c.name AS category_name,
       count(t.id) FILTER (WHERE t.completed)     AS completed_count,
       count(t.id) FILTER (WHERE NOT t.completed) AS active_count
FROM public.categories c
LEFT JOIN public.tasks t ON t.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id;

-- Q6: категории, у которых не менее 4 задач (HAVING).
SELECT c.id AS category_id, c.name AS category_name, count(t.id) AS task_count
FROM public.categories c
JOIN public.tasks t ON t.category_id = c.id
GROUP BY c.id, c.name
HAVING count(t.id) >= 4
ORDER BY c.id;

-- Q7: задача id 4; category_id вывести как "categoryId".
SELECT t.id, t.title, t.completed, t.priority, t.category_id AS "categoryId"
FROM public.tasks t
WHERE t.id = 4;