-- Вариант 7: название содержит API без учёта регистра, плюс категория.
SELECT t.id, t.title, t.completed, t.priority, t.category_id, c.name AS category_name
FROM public.tasks t
JOIN public.categories c ON c.id = t.category_id
WHERE t.title ILIKE '%API%'
ORDER BY t.id;