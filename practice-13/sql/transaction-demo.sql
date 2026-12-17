BEGIN;

INSERT INTO public.tasks (title, priority, category_id)
VALUES ('Транзакция: часть 1', 'low', 1)
RETURNING id;

INSERT INTO public.tasks (title, priority, category_id)
VALUES ('Транзакция: часть 2', 'low', 999);

COMMIT;